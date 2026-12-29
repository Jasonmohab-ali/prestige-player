import { HttpError, json, readJson } from './http';
import { isTimeZone } from '../src/core/schedule';
import type { ViewPlatform } from '../src/core/types';
import { allowedSites, findMedia, readSettings } from './library';
import { confirmRegistration } from './mail';
import type { Context, Env } from './types';
import { notify, type HookEvent } from './webhook';
import { readWebinar, registeredStart } from './webinar';

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
const ID = /^[\w:./?=&%-]{1,300}$/;
/** Really watched, so skipping ahead does not count. The last seconds are often missed, hence 95 instead of 100. */
const MARKS = [25, 50, 75, 95] as const;

const PLATFORMS = ['web', 'ios', 'android'] as const;
const PLATFORM = "COALESCE(platform, 'web')";
const isPlatform = (value: unknown): value is ViewPlatform => PLATFORMS.some((platform) => platform === value);

const number = (value: unknown, max: number) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max ? value : null;

const cleanViewer = (value: unknown): string | null => {
  const text = typeof value === 'string' ? value.trim().slice(0, 120) : '';
  return EMAIL.test(text) ? text.toLowerCase() : text || null;
};
const watched = (buckets: string) => buckets.split('1').length - 1;

/** `confirmed` is who your own website says is watching. That counts for more than what the browser reports. */
export async function saveView(request: Request, env: Env, context: Context, confirmed: (videoId: string) => Promise<string | null>): Promise<Response> {
  const body = await readJson(request);
  const duration = number(body.duration, 86_400);
  const seconds = number(body.secondsWatched, 864_000);
  const percent = number(body.percentReached, 100);
  const { sessionId, videoId, buckets } = body;
  if (typeof sessionId !== 'string' || !/^[\w-]{8,64}$/.test(sessionId) || typeof videoId !== 'string' || !ID.test(videoId)
    || typeof buckets !== 'string' || !/^[01]{100}$/.test(buckets) || duration === null || seconds === null || percent === null) {
    throw new HttpError(400, 'Incomplete view report.');
  }
  const title = typeof body.title === 'string' ? body.title.slice(0, 200) : null;
  const viewer = (await readSettings(env)).trackViewers ? cleanViewer((await confirmed(videoId)) ?? body.viewer) : null;
  const before = env.WEBHOOK_URL ? await env.DB.prepare('SELECT buckets FROM views WHERE session_id = ?1').bind(sessionId).first<{ buckets: string }>() : null;
  // Reports only grow; an older report that arrives late must not overwrite a newer one.
  await env.DB.prepare(`INSERT INTO views (session_id, video_id, title, duration, seconds_watched, percent_reached, buckets, viewer, platform)
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
    ON CONFLICT (session_id) DO UPDATE SET duration = ?4, seconds_watched = ?5, percent_reached = ?6, buckets = ?7, viewer = COALESCE(?8, viewer)
    WHERE video_id = ?2 AND seconds_watched <= ?5`)
    .bind(sessionId, videoId, title, duration, Math.round(seconds), Math.round(percent), buckets, viewer, isPlatform(body.platform) ? body.platform : 'web').run();
  const [from, to] = [before ? watched(before.buckets) : -1, watched(buckets)];
  const event = (type: 'start' | 'progress' | 'complete', reached: number): HookEvent => ({ type, videoId, title, sessionId, viewer, percent: reached });
  notify(env, context, [
    ...(before ? [] : [event('start', 0)]),
    ...MARKS.filter((mark) => from < mark && to >= mark).map((mark) => (mark === 95 ? event('complete', 100) : event('progress', mark))),
  ]);
  return new Response(null, { status: 204 });
}

/** Page someone registered on, for the link in the emails. Only your own websites count, and without what follows the question mark. */
async function registeredPage(env: Env, value: unknown, own: string): Promise<string | null> {
  const url = typeof value === 'string' ? URL.parse(value) : null;
  return url && url.origin !== own && (await allowedSites(env)).includes(url.origin) ? `${url.origin}${url.pathname}`.slice(0, 500) : null;
}

export async function saveEmail(request: Request, env: Env, context: Context): Promise<Response> {
  const body = await readJson(request);
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!EMAIL.test(email) || typeof body.videoId !== 'string' || !ID.test(body.videoId)) throw new HttpError(400, 'Invalid email address.');
  const { videoId } = body;
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) || null : null;
  const row = await findMedia(env, videoId);
  const webinar = row && await readWebinar(env, row);
  const startsAt = webinar ? registeredStart(webinar, body.startsAt) : null;
  // Whoever registers again moves to the newly chosen session.
  const timeZone = typeof body.timeZone === 'string' && body.timeZone.length < 60 && isTimeZone(body.timeZone) ? body.timeZone : null;
  const { origin } = new URL(request.url);
  // Null: the form had no checkbox. A yes stays a yes when someone registers again; taking it back goes through your email program.
  const optIn = typeof body.optIn === 'boolean' ? Number(body.optIn) : null;
  await env.DB.prepare(`INSERT INTO emails (video_id, email, name, starts_at, time_zone, page, server, seat, opt_in) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
    ON CONFLICT (video_id, email) DO UPDATE SET name = COALESCE(?3, name), starts_at = COALESCE(?4, starts_at), time_zone = COALESCE(?5, time_zone),
    page = COALESCE(?6, page), server = ?7, seat = COALESCE(seat, ?8), opt_in = CASE WHEN opt_in = 1 THEN 1 ELSE COALESCE(?9, opt_in) END`)
    .bind(videoId, email, name, startsAt, timeZone, await registeredPage(env, body.page, origin), origin, crypto.randomUUID().replace(/-/g, ''), optIn).run();
  const saved = await env.DB.prepare('SELECT opt_in FROM emails WHERE video_id = ?1 AND email = ?2').bind(videoId, email).first<{ opt_in: number | null }>();
  const agreed = saved?.opt_in == null ? null : saved.opt_in === 1;
  if (webinar && row.published === 1) context.waitUntil(confirmRegistration(env, row, email).catch((error: unknown) => console.error(error)));
  notify(env, context, [webinar
    ? { type: 'registration', videoId, title: row.title, email, name, startsAt, timeZone, optIn: agreed }
    : { type: 'email', videoId, email, name, optIn: agreed }]);
  return json({ ok: true });
}

/** What to count: one video or all of them, in a period, on one platform or everywhere. */
function readFilter(url: URL): { where: string; values: string[] } {
  const day = (name: string, fallback: string) => {
    const value = url.searchParams.get(name);
    return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : fallback;
  };
  const values = [day('from', '0000-01-01'), `${day('to', '9999-12-31')} 23:59:59`];
  const conditions = ['created_at BETWEEN ?1 AND ?2'];
  const videoId = url.searchParams.get('videoId');
  if (videoId) conditions.push(`video_id = ?${values.push(videoId)}`);
  const platform = url.searchParams.get('platform');
  if (isPlatform(platform)) conditions.push(`${PLATFORM} = ?${values.push(platform)}`);
  return { where: conditions.join(' AND '), values };
}

/** Views per day and platform, for the days that have any. */
export async function readDays(env: Env, url: URL): Promise<Response> {
  const { where, values } = readFilter(url);
  const { results } = await env.DB.prepare(`SELECT date(created_at) AS day, ${PLATFORM} AS platform, COUNT(*) AS views FROM views WHERE ${where} GROUP BY 1, 2 ORDER BY 1`)
    .bind(...values).all<{ day: string; platform: ViewPlatform; views: number }>();
  const days = new Map<string, { day: string } & Record<ViewPlatform, number>>();
  for (const { day, platform, views } of results) days.set(day, { ...(days.get(day) ?? { day, web: 0, ios: 0, android: 0 }), [platform]: views });
  return json([...days.values()]);
}

export async function readStats(env: Env, url: URL): Promise<Response> {
  const { where, values } = readFilter(url);
  const [totals, patterns] = await Promise.all([
    env.DB.prepare(`SELECT video_id, MAX(title) AS title, COUNT(*) AS views, SUM(seconds_watched) AS seconds, MAX(duration) AS duration
      FROM views WHERE ${where} GROUP BY video_id ORDER BY views DESC LIMIT 200`)
      .bind(...values).all<{ video_id: string; title: string | null; views: number; seconds: number; duration: number }>(),
    env.DB.prepare(`SELECT video_id, buckets, COUNT(*) AS count FROM views WHERE ${where} GROUP BY video_id, buckets`)
      .bind(...values).all<{ video_id: string; buckets: string; count: number }>(),
  ]);
  const retention = new Map<string, number[]>();
  for (const row of patterns.results) {
    const counts = retention.get(row.video_id) ?? new Array<number>(100).fill(0);
    for (let index = 0; index < 100; index += 1) if (row.buckets[index] === '1') counts[index]! += row.count;
    retention.set(row.video_id, counts);
  }
  return json(totals.results.map((row) => {
    const counts = retention.get(row.video_id) ?? [];
    return {
      videoId: row.video_id, title: row.title, views: row.views, secondsWatched: row.seconds, duration: row.duration,
      averagePercent: counts.reduce((sum, count) => sum + count, 0) / row.views, retention: counts,
    };
  }));
}

/** Forgets a person everywhere, for example when someone asks for it. */
export async function deleteViewer(request: Request, env: Env): Promise<Response> {
  const { viewer } = await readJson(request);
  if (typeof viewer !== 'string') throw new HttpError(400, 'Provide the email address or name.');
  await env.DB.prepare('DELETE FROM emails WHERE email = lower(?1)').bind(viewer).run();
  await env.DB.prepare('DELETE FROM mails WHERE email = lower(?1)').bind(viewer).run();
  await env.DB.prepare('UPDATE views SET viewer = NULL WHERE lower(viewer) = lower(?1)').bind(viewer).run();
  await env.DB.prepare('UPDATE plays SET viewer = NULL WHERE lower(viewer) = lower(?1)').bind(viewer).run();
  return new Response(null, { status: 204 });
}

/** Keeps a spreadsheet from running an entered address as a formula. */
const csvCell = (value: string) => `"${(/^[=+\-@\t\r]/.test(value) ? `'${value}` : value).replace(/"/g, '""')}"`;

export async function readEmails(env: Env, asCsv: boolean): Promise<Response> {
  const { results } = await env.DB.prepare('SELECT email, name, video_id, created_at, starts_at, time_zone, opt_in FROM emails ORDER BY created_at DESC LIMIT 50000')
    .all<{ email: string; name: string | null; video_id: string; created_at: string; starts_at: string | null; time_zone: string | null; opt_in: number | null }>();
  if (!asCsv) return json(results);
  const rows = results.map((row) => [row.email, row.name ?? '', row.video_id, row.created_at, row.starts_at ?? '', row.time_zone ?? '', row.opt_in == null ? '' : row.opt_in === 1 ? 'yes' : 'no'].map(csvCell).join(','));
  return new Response(['email,name,video,date,session,time_zone,opt_in', ...rows].join('\r\n'), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="emails.csv"', 'Cache-Control': 'no-store' },
  });
}

/** How many people registered for each session, with the next session first and past ones after it. */
export async function listSessions(env: Env): Promise<Response> {
  const { results } = await env.DB.prepare(`SELECT emails.video_id AS videoId, media.title, starts_at AS startsAt, COUNT(*) AS registered
    FROM emails LEFT JOIN media ON media.id = emails.video_id WHERE starts_at IS NOT NULL GROUP BY emails.video_id, starts_at
    ORDER BY starts_at < ?1, ABS(julianday(starts_at) - julianday(?1)) LIMIT 100`)
    .bind(new Date().toISOString()).all<{ videoId: string; title: string | null; startsAt: string; registered: number }>();
  return json(results);
}

/** Everyone who left an email address or was recognized while watching. */
export async function listViewers(env: Env): Promise<Response> {
  const { results } = await env.DB.prepare(`SELECT viewer, SUM(videos) AS videos, SUM(seconds) AS seconds, MAX(last) AS lastSeen, MAX(email) AS email, MAX(name) AS name FROM (
      SELECT viewer, COUNT(DISTINCT video_id) AS videos, SUM(seconds_watched) AS seconds, MAX(created_at) AS last, 0 AS email, NULL AS name FROM views WHERE viewer IS NOT NULL GROUP BY viewer
      UNION ALL SELECT email, 0, 0, MAX(created_at), 1, MAX(name) FROM emails GROUP BY email
    ) GROUP BY viewer ORDER BY lastSeen DESC LIMIT 5000`)
    .all<{ viewer: string; videos: number; seconds: number; lastSeen: string; email: number; name: string | null }>();
  return json(results.map((row) => ({ ...row, email: row.email === 1 })));
}

/** What one person watched, per video. Several visits to the same video count together. */
export async function readViewer(env: Env, viewer: string): Promise<Response> {
  const [views, emails] = await Promise.all([
    env.DB.prepare('SELECT video_id, title, buckets, seconds_watched, created_at FROM views WHERE viewer = ?1 ORDER BY created_at DESC LIMIT 2000')
      .bind(viewer).all<{ video_id: string; title: string | null; buckets: string; seconds_watched: number; created_at: string }>(),
    env.DB.prepare('SELECT video_id, created_at, starts_at FROM emails WHERE email = ?1').bind(viewer).all<{ video_id: string; created_at: string; starts_at: string | null }>(),
  ]);
  const videos = new Map<string, { videoId: string; title: string | null; views: number; seconds: number; buckets: string; lastSeen: string }>();
  for (const row of views.results) {
    const known = videos.get(row.video_id);
    videos.set(row.video_id, {
      videoId: row.video_id, title: known?.title ?? row.title, views: (known?.views ?? 0) + 1, seconds: (known?.seconds ?? 0) + row.seconds_watched,
      buckets: known ? [...known.buckets].map((seen, index) => (seen === '1' ? '1' : row.buckets[index])).join('') : row.buckets,
      lastSeen: known?.lastSeen ?? row.created_at,
    });
  }
  return json({ viewer, videos: [...videos.values()], emails: emails.results.map((row) => ({ videoId: row.video_id, createdAt: row.created_at, startsAt: row.starts_at })) });
}
