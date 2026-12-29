import { parseSource, storedAudioId } from '../src/core/source';
import type { Language, MediaItem, PresetInput } from '../src/core/types';
import type { PageTags } from '../src/standalone/page-tags';
import { readPopularity } from './popularity';
import { dropUnusedAudio } from './audio';
import { mergeMails, type MailInput } from './mail-text';
import { HttpError, json, readJson } from './http';
import type { Env } from './types';

const SLUG = /^[a-z0-9-]{1,80}$/;
const MAX_FILE = 1_000_000;
/** Largest value the database holds, for a giveaway. */
const MAX_PDF = 1_900_000;
const PDF = 'application/pdf';
const FILE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif', 'image/svg+xml', 'text/vtt', PDF];

export interface MediaRow {
  id: string;
  title: string;
  config: string;
  private: number;
  protected: number;
  published: number;
  updated_at: string;
}

interface StyleRow {
  id: string;
  name: string;
  config: string;
  updated_at: string;
}

export interface Settings {
  /** Websites allowed to use the player, besides ALLOWED_ORIGINS. */
  sites: string[];
  /** Style for videos without their own choice. */
  defaultStyle: string | null;
  /** Language of the buttons and messages for viewers. */
  language: Language;
  /** Keeps what each recognized viewer watched. Off until you turn it on, because this is personal data. */
  trackViewers: boolean;
  /** Sender of the emails around a webinar. Without an address nothing is sent. */
  mail: Sender;
  /** Google Analytics and Meta Pixel on the shareable pages. */
  tags: PageTags;
}

export interface Sender {
  name: string;
  address: string;
  replyTo: string;
}

export const findMedia = (env: Env, id: string) => env.DB.prepare('SELECT * FROM media WHERE id = ?1').bind(id).first<MediaRow>();

export const present = (row: MediaRow) => ({
  id: row.id, title: row.title, private: row.private === 1, protected: row.protected === 1, published: row.published === 1, updatedAt: row.updated_at, config: JSON.parse(row.config) as MediaItem & { mails?: MailInput },
});
const presentStyle = (row: StyleRow) => ({ id: row.id, name: row.name, updatedAt: row.updated_at, config: JSON.parse(row.config) as PresetInput });

export async function listMedia(env: Env) {
  const { results } = await env.DB.prepare('SELECT * FROM media ORDER BY updated_at DESC LIMIT 1000').all<MediaRow>();
  return results.map(present);
}

export const readMails = async (env: Env, row: MediaRow) => {
  const { config } = present(row);
  return mergeMails(config.language ?? (await readSettings(env)).language, config.mails);
};

/** Replaces a style's name with the style itself, so the player has nothing to look up. */
export async function resolveMedia(env: Env, row: MediaRow, origin: string) {
  const { config: { mails: _mails, ...config }, ...rest } = present(row);
  // The texts of the emails are nobody's business but yours.
  const media: typeof rest & { config: MediaItem } = { ...rest, config };
  const settings = await readSettings(env);
  media.config = { language: settings.language, ...media.config };
  if (media.protected) {
    const audio = storedAudioId(media.config.src) !== null;
    const poster = media.config.poster || (audio ? undefined : `${origin}/poster/${row.id}`);
    // Loose pictures of the video would make the lock pointless.
    const { thumbnails: _thumbnails, ...rest } = media.config;
    media.config = { ...rest, src: `${origin}/api/play/${row.id}`, ...(poster && { poster }), ...(audio && { audio }) };
  }
  const chosen = media.config.preset ?? settings.defaultStyle ?? undefined;
  if (typeof chosen === 'string') {
    const style = await env.DB.prepare('SELECT * FROM styles WHERE id = ?1').bind(chosen).first<StyleRow>();
    media.config = { ...media.config, preset: style ? presentStyle(style).config : chosen };
  }
  const popularity = await readPopularity(env, row.id, media.config);
  return { ...media, config: { ...media.config, ...(popularity && { popularity }) } };
}

export function checkSlug(id: string): void {
  if (!SLUG.test(id)) throw new HttpError(400, 'Use only lowercase letters, digits and hyphens in the address.');
}

export async function saveMedia(request: Request, env: Env, id: string): Promise<Response> {
  checkSlug(id);
  const body = await readJson(request);
  const config = body.config as Partial<MediaItem> | undefined;
  if (typeof body.title !== 'string' || !body.title.trim() || !config?.src) throw new HttpError(400, 'Title and config.src are required.');
  let source;
  try {
    source = parseSource(config.src);
  } catch (error) {
    throw new HttpError(400, error instanceof Error ? error.message : 'Invalid video link.');
  }
  const isPrivate = body.private === true;
  const ownAudio = storedAudioId(config.src) !== null;
  // Members only without a lock would be false security: one member could pass on the link. Uploaded audio has no open link at all.
  const isProtected = isPrivate || ownAudio || body.protected === true;
  if (isProtected && source.type !== 'cloudflare' && !ownAudio) throw new HttpError(400, 'The copy lock only works with videos on Cloudflare and with uploaded audio.');
  if (isProtected && !ownAudio && !env.STREAM) throw new HttpError(501, 'Connect Cloudflare Stream first. Without that connection the regular link stays open.');
  const wasProtected = (await findMedia(env, id))?.protected === 1;
  // Without this step the video can still be watched with the regular Cloudflare link. Also for an existing video, because the link may have changed.
  if ((isProtected || wasProtected) && source.type === 'cloudflare' && env.STREAM) {
    await env.STREAM.video(source.id).update({ requireSignedURLs: isProtected }).catch((error: unknown) => {
      console.error(error);
      throw new HttpError(502, 'Cloudflare could not change the protection of this video. Is the video in this account?');
    });
  }
  await env.DB.prepare(`INSERT INTO media (id, title, config, private, published, protected) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
    ON CONFLICT (id) DO UPDATE SET title = ?2, config = ?3, private = ?4, published = ?5, protected = ?6, updated_at = datetime('now')`)
    .bind(id, body.title.trim(), JSON.stringify(config), isPrivate ? 1 : 0, body.published === true ? 1 : 0, isProtected ? 1 : 0).run();
  return json(present((await findMedia(env, id))!));
}

export async function deleteMedia(env: Env, id: string): Promise<Response> {
  const row = await findMedia(env, id);
  await env.DB.prepare('DELETE FROM media WHERE id = ?1').bind(id).run();
  const audio = row && storedAudioId(present(row).config.src);
  if (audio) await dropUnusedAudio(env, audio);
  return new Response(null, { status: 204 });
}

export async function listStyles(env: Env): Promise<Response> {
  const { results } = await env.DB.prepare('SELECT * FROM styles ORDER BY name LIMIT 500').all<StyleRow>();
  return json(results.map(presentStyle));
}

export async function saveStyle(request: Request, env: Env, id: string): Promise<Response> {
  checkSlug(id);
  const { name, config } = await readJson(request);
  if (typeof name !== 'string' || !name.trim() || typeof config !== 'object' || config === null) throw new HttpError(400, 'Name and config are required.');
  await env.DB.prepare(`INSERT INTO styles (id, name, config) VALUES (?1, ?2, ?3)
    ON CONFLICT (id) DO UPDATE SET name = ?2, config = ?3, updated_at = datetime('now')`).bind(id, name.trim(), JSON.stringify(config)).run();
  return json(presentStyle((await env.DB.prepare('SELECT * FROM styles WHERE id = ?1').bind(id).first<StyleRow>())!));
}

export async function deleteStyle(env: Env, id: string): Promise<Response> {
  const used = (await listMedia(env)).filter((media) => media.config.preset === id);
  if (used.length > 0) throw new HttpError(409, `This style is still in use by: ${used.map((media) => media.title).join(', ')}.`);
  await env.DB.prepare('DELETE FROM styles WHERE id = ?1').bind(id).run();
  const settings = await readSettings(env);
  if (settings.defaultStyle === id) await storeSettings(env, { ...settings, defaultStyle: null });
  return new Response(null, { status: 204 });
}

export async function readSettings(env: Env): Promise<Settings> {
  const { results } = await env.DB.prepare('SELECT name, value FROM settings').all<{ name: string; value: string }>();
  const values = new Map(results.map((row) => [row.name, JSON.parse(row.value) as unknown]));
  return {
    sites: (values.get('sites') as string[] | undefined) ?? [], defaultStyle: (values.get('defaultStyle') as string | null | undefined) ?? null,
    language: values.get('language') === 'nl' ? 'nl' : 'en', trackViewers: values.get('trackViewers') === true,
    mail: { name: '', address: '', replyTo: '', ...(values.get('mail') as Partial<Sender> | undefined) },
    tags: { measurementId: '', pixelId: '', privacyUrl: '', ...(values.get('tags') as Partial<PageTags> | undefined) },
  };
}

async function storeSettings(env: Env, settings: Settings): Promise<void> {
  for (const [name, value] of Object.entries(settings)) {
    await env.DB.prepare('INSERT INTO settings (name, value) VALUES (?1, ?2) ON CONFLICT (name) DO UPDATE SET value = ?2').bind(name, JSON.stringify(value)).run();
  }
}

export async function describeSettings(env: Env): Promise<Response> {
  return json({ ...(await readSettings(env)), connections: { stream: Boolean(env.STREAM), audio: Boolean(env.AUDIO), webhook: Boolean(env.WEBHOOK_URL), email: Boolean(env.EMAIL) } });
}

function checkSender(value: unknown): Sender {
  const given = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
  // A line break could add headers of its own to an email.
  const text = (key: keyof Sender) => (typeof given[key] === 'string' ? (given[key] as string).replace(/[\r\n<>"]/g, '').trim().slice(0, 200) : '');
  const sender: Sender = { name: text('name'), address: text('address'), replyTo: text('replyTo') };
  for (const address of [sender.address, sender.replyTo]) if (address && !/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(address)) throw new HttpError(400, `"${address}" is not a valid email address.`);
  return sender;
}

function checkTags(value: unknown): PageTags {
  const given = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
  const text = (key: keyof PageTags) => (typeof given[key] === 'string' ? (given[key] as string).trim() : '');
  const tags: PageTags = { measurementId: text('measurementId').toUpperCase(), pixelId: text('pixelId'), privacyUrl: text('privacyUrl') };
  if (tags.measurementId && !/^G-[A-Z0-9]{4,20}$/.test(tags.measurementId)) throw new HttpError(400, 'A Google Analytics measurement ID looks like G-XXXXXXXXXX. You find it in Google Analytics under Admin, Data streams.');
  if (tags.pixelId && !/^[1-9]\d{5,21}$/.test(tags.pixelId)) throw new HttpError(400, 'A Meta Pixel ID is a long number. You find it in Meta Events Manager.');
  if (tags.privacyUrl && !/^https?:$/.test(URL.parse(tags.privacyUrl)?.protocol ?? '')) throw new HttpError(400, 'The address of the privacy statement starts with https://.');
  if ((tags.measurementId || tags.pixelId) && !tags.privacyUrl) throw new HttpError(400, 'Fill in the address of your privacy statement. Visitors have to be able to read what happens before they agree.');
  return tags;
}

export async function allowedSites(env: Env): Promise<string[]> {
  return [...(env.ALLOWED_ORIGINS ?? '').split(',').map((item) => item.trim()).filter(Boolean), ...(await readSettings(env)).sites];
}

export async function saveSettings(request: Request, env: Env): Promise<Response> {
  const { sites, defaultStyle, language, trackViewers, mail, tags } = await readJson(request);
  if (!Array.isArray(sites) || (defaultStyle !== null && typeof defaultStyle !== 'string')) throw new HttpError(400, 'Incomplete settings.');
  const origins = sites.map((site: unknown) => {
    // An iPhone app made with Capacitor or Ionic has an address of its own.
    if (typeof site === 'string' && /^(capacitor|ionic):\/\/localhost$/.test(site.trim())) return site.trim();
    const url = typeof site === 'string' ? URL.parse(/^https?:\/\//.test(site.trim()) ? site.trim() : `https://${site.trim()}`) : null;
    if (!url?.hostname.match(/\.|^localhost$/)) throw new HttpError(400, `"${String(site)}" is not a valid web address.`);
    return url.origin;
  });
  await storeSettings(env, { sites: [...new Set(origins)], defaultStyle, language: language === 'nl' ? 'nl' : 'en', trackViewers: trackViewers === true, mail: checkSender(mail), tags: checkTags(tags) });
  return describeSettings(env);
}

/** Name under which a visitor saves a giveaway. */
const fileName = (name: string) => `${name.replace(/\.pdf$/i, '').normalize('NFD').replace(/[^\w .-]/g, '').trim().slice(0, 80) || 'download'}.pdf`;

/** Stores a logo, image, caption file or giveaway. The same file always gets the same address. */
export async function saveFile(request: Request, env: Env): Promise<Response> {
  const type = request.headers.get('Content-Type')?.split(';')[0]?.trim() ?? '';
  if (!FILE_TYPES.includes(type)) throw new HttpError(415, 'Choose a png, jpg, webp, gif, avif, svg, vtt or pdf.');
  const data = await request.arrayBuffer();
  if (data.byteLength === 0) throw new HttpError(400, 'This file is empty.');
  const [largest, size] = type === PDF ? [MAX_PDF, '1.9 MB'] : [MAX_FILE, '1 MB'];
  if (data.byteLength > largest) throw new HttpError(413, `This file is larger than ${size}. Make it smaller and try again.`);
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  const id = [...hash.slice(0, 16)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  await env.DB.prepare('INSERT INTO files (id, type, data) VALUES (?1, ?2, ?3) ON CONFLICT DO NOTHING').bind(id, type, data).run();
  const url = new URL(request.url);
  const name = type === PDF ? `/${encodeURIComponent(fileName(url.searchParams.get('name') ?? ''))}` : '';
  return json({ url: `${url.origin}/files/${id}${name}` });
}

export async function readFile(env: Env, id: string, name = ''): Promise<Response> {
  const row = await env.DB.prepare('SELECT type, data FROM files WHERE id = ?1').bind(id).first<{ type: string; data: number[] | ArrayBuffer }>();
  if (!row) throw new HttpError(404, 'File not found.');
  if (row.type === PDF) {
    return new Response(new Uint8Array(row.data), {
      headers: { 'Content-Type': PDF, 'Content-Disposition': `attachment; filename="${fileName(name)}"`, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' },
    });
  }
  return new Response(new Uint8Array(row.data), {
    headers: {
      'Content-Type': row.type, 'Cache-Control': 'public, max-age=31536000, immutable', 'Access-Control-Allow-Origin': '*', 'X-Content-Type-Options': 'nosniff',
      // An svg can contain scripts; opened on its own it may not run anything.
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  });
}

const MAX_SECONDS = 6 * 3600;

export async function listStream(env: Env): Promise<Response> {
  const videos = await requireStream(env).videos.list({ limit: 100 });
  return json(videos.map((video) => ({
    id: video.id, name: video.meta.name ?? video.id, thumbnail: video.thumbnail, duration: video.duration, ready: video.readyToStream,
    src: video.hlsPlaybackUrl, private: video.requireSignedURLs === true,
  })));
}

/** Returns a one-time address where the browser sends a video straight to Cloudflare. */
export async function createUpload(request: Request, env: Env): Promise<Response> {
  const { name, seconds } = await readJson(request);
  if (typeof seconds !== 'number' || !(seconds > 0) || seconds > MAX_SECONDS) throw new HttpError(400, 'A video can be at most 6 hours long.');
  // Slightly wider, because browsers round the length.
  const upload = await requireStream(env).createDirectUpload({
    // Closed from the first second, so also before the video is added here.
    maxDurationSeconds: Math.ceil(seconds) + 5, requireSignedURLs: true, meta: { name: String(name ?? 'Video').slice(0, 200) } });
  return json({ id: upload.id, uploadURL: upload.uploadURL });
}

export function requireStream(env: Env): NonNullable<Env['STREAM']> {
  if (!env.STREAM) throw new HttpError(501, 'The STREAM binding is missing from wrangler.jsonc.');
  return env.STREAM;
}
