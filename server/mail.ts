import { isTimeZone } from '../src/core/schedule';
import { SEAT } from '../src/core/seat';
import type { Language, PresetConfig } from '../src/core/types';
import { HttpError, json, readJson } from './http';
import { findMedia, readMails, readSettings, type MediaRow, type Sender } from './library';
import { escapeHtml, MAIL_KINDS, renderMail, type MailKind, type Mails } from './mail-text';
import type { Env } from './types';
import { readPreset, sessionStartOf } from './webinar';

const MINUTE = 60_000;
/** Keeps one run within what a Worker may do at once. The next run goes on where this one stopped. */
const MAX_PER_RUN = 250;
const AT_ONCE = 5;
const MAX_ATTEMPTS = 6;
/** Nobody should be able to fill someone else's mailbox by registering that address over and over. */
const MAX_PER_ADDRESS = 10;
/** An email that is later than this no longer makes sense, for example after switching it on for an old webinar. */
const TOO_LATE = 24 * 60 * MINUTE;

interface Registered {
  video_id: string;
  email: string;
  name: string | null;
  starts_at: string | null;
  time_zone: string | null;
  page: string | null;
  server: string;
  seat: string;
}
const COLUMNS = 'e.video_id, e.email, e.name, e.starts_at, e.time_zone, e.page, e.server, e.seat';

/** A webinar with everything its emails need. */
interface Mailing {
  row: MediaRow;
  mails: Mails;
  preset: PresetConfig;
  language: Language;
  sender: Sender;
}

async function readMailing(env: Env, row: MediaRow, sender: Sender | null): Promise<Mailing | null> {
  const mails = await readMails(env, row);
  if (!sender || !MAIL_KINDS.some((kind) => mails[kind].enabled)) return null;
  const { preset, language } = await readPreset(env, row);
  return preset.webinar.enabled ? { row, mails, preset, language, sender } : null;
}

/** Without a connection or a sender nothing is sent. */
export async function readSender(env: Env): Promise<Sender | null> {
  const { mail } = await readSettings(env);
  return env.EMAIL && mail.address ? mail : null;
}

/** Only addresses an email program can open. */
function absolute(link: string | undefined, server: string): string | null {
  const url = link ? URL.parse(link, server) : null;
  return url && /^https?:$/.test(url.protocol) ? url.href : null;
}

function compose(mailing: Mailing, kind: MailKind, person: Registered, start: string | null) {
  const { row, mails, preset, language } = mailing;
  const { webinar, giveaway, style } = preset;
  const link = new URL(person.page ?? `/v/${encodeURIComponent(row.id)}`, person.server);
  link.searchParams.set(SEAT, person.seat);
  const gift = giveaway.enabled ? absolute(giveaway.link, person.server) : null;
  const zone = person.time_zone && isTimeZone(person.time_zone) ? person.time_zone : webinar.timeZone;
  return renderMail({
    language, subject: mails[kind].subject, text: mails[kind].text, title: row.title, name: person.name, start: start ? Date.parse(start) : null,
    timeZone: isTimeZone(zone) ? zone : 'UTC', link: link.href, giveaway: gift ? { link: gift, headline: giveaway.headline, buttonText: giveaway.buttonText } : null,
    stop: `${person.server}/stop/${person.seat}`, buttonColor: webinar.buttonColor ?? style.brandColor ?? '#000000', logo: absolute(webinar.logo ?? style.logo, person.server),
  });
}

async function send(env: Env, sender: Sender, to: string, content: ReturnType<typeof renderMail>, stop: string): Promise<void> {
  await env.EMAIL!.send({
    to, from: { email: sender.address, name: sender.name || sender.address }, ...(sender.replyTo && { replyTo: sender.replyTo }), ...content,
    headers: { 'List-Unsubscribe': `<${stop}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
  });
}

const codeOf = (error: unknown) => (error instanceof Error && 'code' in error && typeof error.code === 'string' ? error.code : 'E_UNKNOWN');
/** An address that does not accept email will not do so later either. */
const isFinal = (code: string) => code === 'E_UNKNOWN' || code.startsWith('E_RECIPIENT') || code.startsWith('E_VALIDATION');

/** Sends one email, at most once per person and session. */
async function deliver(env: Env, mailing: Mailing, kind: MailKind, person: Registered, start: string | null): Promise<void> {
  const key = [person.video_id, person.email, kind, start ?? ''];
  const now = Date.now();
  // Claims the email first. Two runs at the same time then never both send it.
  const claimed = await env.DB.prepare(`INSERT INTO mails (video_id, email, kind, session, status, at) VALUES (?1, ?2, ?3, ?4, 'busy', ?5)
    ON CONFLICT DO UPDATE SET status = 'busy', attempts = attempts + 1, at = ?5 WHERE status = 'retry' AND retry_at <= ?5 RETURNING attempts`)
    .bind(...key, new Date(now).toISOString()).first<{ attempts: number }>();
  if (!claimed) return;
  const finish = (status: string, error: string | null, retryAt: string | null) =>
    env.DB.prepare('UPDATE mails SET status = ?5, error = ?6, retry_at = ?7 WHERE video_id = ?1 AND email = ?2 AND kind = ?3 AND session = ?4').bind(...key, status, error, retryAt).run();
  try {
    await send(env, mailing.sender, person.email, compose(mailing, kind, person, start), `${person.server}/stop/${person.seat}`);
  } catch (error) {
    const code = codeOf(error);
    console.error(`Email "${kind}" for ${mailing.row.id} was not sent: ${code}`);
    const again = !isFinal(code) && claimed.attempts < MAX_ATTEMPTS;
    await finish(again ? 'retry' : 'failed', code, again ? new Date(now + claimed.attempts ** 2 * 5 * MINUTE).toISOString() : null);
    return;
  }
  await finish('sent', null, null);
}

/** Confirmation right after registering. */
export async function confirmRegistration(env: Env, row: MediaRow, email: string): Promise<void> {
  const mailing = await readMailing(env, row, await readSender(env));
  if (!mailing?.mails.confirm.enabled) return;
  const person = await env.DB.prepare(`SELECT ${COLUMNS} FROM emails e WHERE e.video_id = ?1 AND e.email = ?2 AND e.mail_off = 0`).bind(row.id, email).first<Registered>();
  const recent = await env.DB.prepare('SELECT COUNT(*) AS count FROM mails WHERE email = ?1 AND at > ?2').bind(email, new Date(Date.now() - TOO_LATE).toISOString()).first<{ count: number }>();
  if (!person || (recent?.count ?? 0) >= MAX_PER_ADDRESS) return;
  const start = sessionStartOf(mailing.preset.webinar, person.starts_at);
  // Two emails within a few minutes is one too many.
  if (start && Date.parse(start) - Date.now() <= mailing.mails.remind.minutes * MINUTE) {
    await env.DB.prepare("INSERT INTO mails (video_id, email, kind, session, status, at) VALUES (?1, ?2, 'remind', ?3, 'skipped', ?4) ON CONFLICT DO NOTHING")
      .bind(row.id, email, start, new Date().toISOString()).run();
  }
  await deliver(env, mailing, 'confirm', person, start);
}

/** People whose session is within these moments and who did not get this email yet. */
async function findDue(env: Env, { row, preset }: Mailing, kind: MailKind, from: number, to: number, limit: number): Promise<Registered[]> {
  const fixed = sessionStartOf(preset.webinar, null);
  const { results } = await env.DB.prepare(`SELECT ${COLUMNS} FROM emails e
    LEFT JOIN mails m ON m.video_id = e.video_id AND m.email = e.email AND m.kind = ?2 AND m.session = COALESCE(?3, e.starts_at, '')
    WHERE e.video_id = ?1 AND e.mail_off = 0 AND e.seat IS NOT NULL AND e.server IS NOT NULL
    AND COALESCE(?3, e.starts_at, strftime('%Y-%m-%dT%H:%M:%fZ', e.created_at)) BETWEEN ?4 AND ?5
    AND (m.status IS NULL OR (m.status = 'retry' AND m.retry_at <= ?6)) LIMIT ?7`)
    .bind(row.id, kind, fixed, new Date(from).toISOString(), new Date(to).toISOString(), new Date().toISOString(), limit).all<Registered>();
  return results;
}

/** Runs every few minutes: reminders, follow-ups and confirmations that did not succeed at first. */
export async function sendDueMails(env: Env): Promise<void> {
  const sender = await readSender(env);
  if (!sender) return;
  const { results } = await env.DB.prepare(`SELECT * FROM media WHERE published = 1 AND config LIKE '%"mails"%' LIMIT 500`).all<MediaRow>();
  const now = Date.now();
  let left = MAX_PER_RUN;
  for (const row of results) {
    const mailing = await readMailing(env, row, sender);
    if (!mailing) continue;
    const { mails, preset: { webinar } } = mailing;
    const jobs: Array<{ kind: MailKind; person: Registered }> = [];
    const add = async (kind: MailKind, from: number, to: number) => {
      const people = await findDue(env, mailing, kind, from, to, left);
      left -= people.length;
      jobs.push(...people.map((person) => ({ kind, person })));
    };
    if (mails.remind.enabled) await add('remind', now, now + mails.remind.minutes * MINUTE);
    if (mails.follow.enabled) await add('follow', now - mails.follow.hours * 60 * MINUTE - TOO_LATE, now - mails.follow.hours * 60 * MINUTE);
    if (mails.confirm.enabled) {
      const again = await env.DB.prepare(`SELECT ${COLUMNS} FROM mails m JOIN emails e ON e.video_id = m.video_id AND e.email = m.email
        WHERE m.video_id = ?1 AND m.kind = 'confirm' AND m.status = 'retry' AND m.retry_at <= ?2 AND m.session = COALESCE(?3, e.starts_at, '') AND e.mail_off = 0 LIMIT ?4`)
        .bind(row.id, new Date(now).toISOString(), sessionStartOf(webinar, null), left).all<Registered>();
      left -= again.results.length;
      jobs.push(...again.results.map((person) => ({ kind: 'confirm' as const, person })));
    }
    for (let index = 0; index < jobs.length; index += AT_ONCE) {
      await Promise.all(jobs.slice(index, index + AT_ONCE).map(({ kind, person }) => deliver(env, mailing, kind, person, sessionStartOf(webinar, person.starts_at))));
    }
    if (left <= 0) return;
  }
}

/** How many emails went out for a webinar, and why others did not. */
export async function countMails(env: Env, id: string): Promise<Response> {
  const { results } = await env.DB.prepare(`SELECT kind, status, error, COUNT(*) AS count FROM mails WHERE video_id = ?1 AND status IN ('sent', 'failed', 'retry') GROUP BY kind, status, error`)
    .bind(id).all<{ kind: MailKind; status: 'sent' | 'failed' | 'retry'; error: string | null; count: number }>();
  return json(results);
}

/** Sends one of the emails of a webinar to yourself, to see how it arrives. */
export async function sendTestMail(request: Request, env: Env, id: string): Promise<Response> {
  const { kind, to } = await readJson(request);
  const wanted = MAIL_KINDS.find((item) => item === kind);
  if (!wanted || typeof to !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) throw new HttpError(400, 'Enter an email address.');
  const row = await findMedia(env, id);
  if (!row) throw new HttpError(404, 'Video not found.');
  if (!env.EMAIL) throw new HttpError(501, 'Connect Cloudflare Email Service first. The steps are in the guide.');
  const sender = await readSender(env);
  if (!sender) throw new HttpError(409, 'Fill in the sender under Settings first.');
  const mails = await readMails(env, row);
  const { preset, language } = await readPreset(env, row);
  const start = sessionStartOf(preset.webinar, new Date(Date.now() + 24 * 60 * MINUTE).toISOString());
  const server = new URL(request.url).origin;
  const person: Registered = { video_id: id, email: to, name: 'Alex', starts_at: null, time_zone: null, page: null, server, seat: 'test' };
  try {
    await send(env, sender, to, compose({ row, mails, preset, language, sender }, wanted, person, start), `${server}/stop/test`);
  } catch (error) {
    console.error(error);
    throw new HttpError(502, `Cloudflare did not send the email: ${codeOf(error)}.`);
  }
  return json({ ok: true });
}

const findSeat = (env: Env, seat: string) => env.DB.prepare(`SELECT ${COLUMNS} FROM emails e WHERE e.seat = ?1`).bind(seat).first<Registered>();

/** Tells the player who opened the link from an email. The seat is random and only in that person's email. */
export async function readSeat(env: Env, seat: string): Promise<Response> {
  const person = await findSeat(env, seat);
  if (!person) throw new HttpError(404, 'This link is no longer valid.');
  return json({
    videoId: person.video_id, email: person.email, ...(person.name && { name: person.name }),
    ...(person.starts_at && { startsAt: person.starts_at }), ...(person.time_zone && { timeZone: person.time_zone }),
  });
}

const STOP: Record<Language, { ask: string; button: string; done: string }> = {
  en: { ask: 'Do you want no more emails about this webinar?', button: 'Stop the emails', done: 'You will get no more emails about this webinar.' },
  nl: { ask: 'Wil je geen e-mails meer over dit webinar?', button: 'Stop de e-mails', done: 'Je krijgt geen e-mails meer over dit webinar.' },
};

/** Asks first, because some mailboxes open every link in an email by themselves. */
export async function stopMails(request: Request, env: Env, seat: string): Promise<Response> {
  const person = await findSeat(env, seat);
  const row = person && await findMedia(env, person.video_id);
  const language = row ? (await readPreset(env, row)).language : (await readSettings(env)).language;
  const stopped = request.method === 'POST';
  if (stopped) await env.DB.prepare('UPDATE emails SET mail_off = 1 WHERE seat = ?1').bind(seat).run();
  const texts = STOP[language];
  return new Response(`<!doctype html><html lang="${language}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${texts.button}</title>
<style>body { margin: 0; min-height: 100vh; display: grid; place-content: center; padding: 24px; box-sizing: border-box; font: 1.125rem/1.5 system-ui, sans-serif; color: #000; background: #fff; } h1 { margin: 0 0 20px; font-size: 1.5rem; line-height: 1.25; } button { min-height: 46px; padding: 0 20px; border: 0; border-radius: 6px; font: inherit; font-weight: 600; color: #fff; background: #000; cursor: pointer; } button:focus-visible { outline: 3px solid #000; outline-offset: 3px; }</style></head>
<body><main><h1>${escapeHtml(stopped ? texts.done : texts.ask)}</h1>${stopped ? '' : `<form method="post"><button>${texts.button}</button></form>`}</main></body></html>`,
  { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'same-origin', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'" } });
}
