import { parseSource } from '../src/core/source';
import type { MediaItem, PresetInput } from '../src/core/types';
import { HttpError, json, readJson } from './http';
import type { Env } from './types';

const SLUG = /^[a-z0-9-]{1,80}$/;
const MAX_FILE = 1_000_000;
const FILE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif', 'image/svg+xml', 'text/vtt'];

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
  /** Websites die de speler mogen gebruiken, naast ALLOWED_ORIGINS. */
  sites: string[];
  /** Stijl voor video's zonder eigen keuze. */
  defaultStyle: string | null;
}

export const findMedia = (env: Env, id: string) => env.DB.prepare('SELECT * FROM media WHERE id = ?1').bind(id).first<MediaRow>();

export const present = (row: MediaRow) => ({
  id: row.id, title: row.title, private: row.private === 1, protected: row.protected === 1, published: row.published === 1, updatedAt: row.updated_at, config: JSON.parse(row.config) as MediaItem,
});
const presentStyle = (row: StyleRow) => ({ id: row.id, name: row.name, updatedAt: row.updated_at, config: JSON.parse(row.config) as PresetInput });

export async function listMedia(env: Env) {
  const { results } = await env.DB.prepare('SELECT * FROM media ORDER BY updated_at DESC LIMIT 1000').all<MediaRow>();
  return results.map(present);
}

/** Vervangt de naam van een stijl door de stijl zelf, zodat de speler niets hoeft op te zoeken. */
export async function resolveMedia(env: Env, row: MediaRow, origin: string) {
  const media = present(row);
  if (media.protected) media.config = { ...media.config, src: `${origin}/api/play/${row.id}`, poster: media.config.poster || `${origin}/poster/${row.id}` };
  const chosen = media.config.preset ?? (await readSettings(env)).defaultStyle ?? undefined;
  if (typeof chosen !== 'string') return media;
  const style = await env.DB.prepare('SELECT * FROM styles WHERE id = ?1').bind(chosen).first<StyleRow>();
  return { ...media, config: { ...media.config, preset: style ? presentStyle(style).config : chosen } };
}

function checkSlug(id: string): void {
  if (!SLUG.test(id)) throw new HttpError(400, 'Gebruik in het adres alleen kleine letters, cijfers en streepjes.');
}

export async function saveMedia(request: Request, env: Env, id: string): Promise<Response> {
  checkSlug(id);
  const body = await readJson(request);
  const config = body.config as Partial<MediaItem> | undefined;
  if (typeof body.title !== 'string' || !body.title.trim() || !config?.src) throw new HttpError(400, 'Titel en config.src zijn verplicht.');
  let source;
  try {
    source = parseSource(config.src);
  } catch (error) {
    throw new HttpError(400, error instanceof Error ? error.message : 'Ongeldige videolink.');
  }
  const isPrivate = body.private === true;
  // Alleen voor leden zonder slot zou schijnveiligheid zijn: één lid kan dan de link doorgeven.
  const isProtected = isPrivate || body.protected === true;
  if (isProtected && source.type !== 'cloudflare') throw new HttpError(400, "Het kopieerslot werkt alleen bij Cloudflare-video's.");
  if (isProtected && !env.STREAM) throw new HttpError(501, 'Zet eerst de koppeling met Cloudflare Stream aan. Zonder die koppeling blijft de gewone link open.');
  const wasProtected = (await findMedia(env, id))?.protected === 1;
  // Zonder deze stap blijft de video met de gewone Cloudflare-link te bekijken. Ook bij een bestaande video, want de link kan gewijzigd zijn.
  if ((isProtected || wasProtected) && source.type === 'cloudflare' && env.STREAM) {
    await env.STREAM.video(source.id).update({ requireSignedURLs: isProtected }).catch((error: unknown) => {
      console.error(error);
      throw new HttpError(502, 'Cloudflare kon de afscherming van deze video niet wijzigen. Staat de video in dit account?');
    });
  }
  await env.DB.prepare(`INSERT INTO media (id, title, config, private, published, protected) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
    ON CONFLICT (id) DO UPDATE SET title = ?2, config = ?3, private = ?4, published = ?5, protected = ?6, updated_at = datetime('now')`)
    .bind(id, body.title.trim(), JSON.stringify(config), isPrivate ? 1 : 0, body.published === true ? 1 : 0, isProtected ? 1 : 0).run();
  return json(present((await findMedia(env, id))!));
}

export async function listStyles(env: Env): Promise<Response> {
  const { results } = await env.DB.prepare('SELECT * FROM styles ORDER BY name LIMIT 500').all<StyleRow>();
  return json(results.map(presentStyle));
}

export async function saveStyle(request: Request, env: Env, id: string): Promise<Response> {
  checkSlug(id);
  const { name, config } = await readJson(request);
  if (typeof name !== 'string' || !name.trim() || typeof config !== 'object' || config === null) throw new HttpError(400, 'Naam en config zijn verplicht.');
  await env.DB.prepare(`INSERT INTO styles (id, name, config) VALUES (?1, ?2, ?3)
    ON CONFLICT (id) DO UPDATE SET name = ?2, config = ?3, updated_at = datetime('now')`).bind(id, name.trim(), JSON.stringify(config)).run();
  return json(presentStyle((await env.DB.prepare('SELECT * FROM styles WHERE id = ?1').bind(id).first<StyleRow>())!));
}

export async function deleteStyle(env: Env, id: string): Promise<Response> {
  const used = (await listMedia(env)).filter((media) => media.config.preset === id);
  if (used.length > 0) throw new HttpError(409, `Deze stijl is nog in gebruik bij: ${used.map((media) => media.title).join(', ')}.`);
  await env.DB.prepare('DELETE FROM styles WHERE id = ?1').bind(id).run();
  const settings = await readSettings(env);
  if (settings.defaultStyle === id) await storeSettings(env, { ...settings, defaultStyle: null });
  return new Response(null, { status: 204 });
}

export async function readSettings(env: Env): Promise<Settings> {
  const { results } = await env.DB.prepare('SELECT name, value FROM settings').all<{ name: string; value: string }>();
  const values = new Map(results.map((row) => [row.name, JSON.parse(row.value) as unknown]));
  return { sites: (values.get('sites') as string[] | undefined) ?? [], defaultStyle: (values.get('defaultStyle') as string | null | undefined) ?? null };
}

async function storeSettings(env: Env, settings: Settings): Promise<void> {
  for (const [name, value] of Object.entries(settings)) {
    await env.DB.prepare('INSERT INTO settings (name, value) VALUES (?1, ?2) ON CONFLICT (name) DO UPDATE SET value = ?2').bind(name, JSON.stringify(value)).run();
  }
}

export async function describeSettings(env: Env): Promise<Response> {
  return json({ ...(await readSettings(env)), connections: { stream: Boolean(env.STREAM), emailWebhook: Boolean(env.EMAIL_WEBHOOK) } });
}

export async function saveSettings(request: Request, env: Env): Promise<Response> {
  const { sites, defaultStyle } = await readJson(request);
  if (!Array.isArray(sites) || (defaultStyle !== null && typeof defaultStyle !== 'string')) throw new HttpError(400, 'Onvolledige instellingen.');
  const origins = sites.map((site: unknown) => {
    const url = typeof site === 'string' ? URL.parse(/^https?:\/\//.test(site.trim()) ? site.trim() : `https://${site.trim()}`) : null;
    if (!url?.hostname.match(/\.|^localhost$/)) throw new HttpError(400, `"${String(site)}" is geen geldig webadres.`);
    return url.origin;
  });
  await storeSettings(env, { sites: [...new Set(origins)], defaultStyle });
  return describeSettings(env);
}

/** Bewaart een logo, beeld of ondertitelbestand. Hetzelfde bestand krijgt altijd hetzelfde adres. */
export async function saveFile(request: Request, env: Env): Promise<Response> {
  const type = request.headers.get('Content-Type')?.split(';')[0]?.trim() ?? '';
  if (!FILE_TYPES.includes(type)) throw new HttpError(415, 'Kies een png, jpg, webp, gif, avif, svg of vtt.');
  const data = await request.arrayBuffer();
  if (data.byteLength === 0) throw new HttpError(400, 'Dit bestand is leeg.');
  if (data.byteLength > MAX_FILE) throw new HttpError(413, 'Dit bestand is groter dan 1 MB. Maak het kleiner en probeer het opnieuw.');
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  const id = [...hash.slice(0, 16)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  await env.DB.prepare('INSERT INTO files (id, type, data) VALUES (?1, ?2, ?3) ON CONFLICT DO NOTHING').bind(id, type, data).run();
  return json({ url: `${new URL(request.url).origin}/files/${id}` });
}

export async function readFile(env: Env, id: string): Promise<Response> {
  const row = await env.DB.prepare('SELECT type, data FROM files WHERE id = ?1').bind(id).first<{ type: string; data: number[] | ArrayBuffer }>();
  if (!row) throw new HttpError(404, 'Bestand niet gevonden.');
  return new Response(new Uint8Array(row.data), {
    headers: {
      'Content-Type': row.type, 'Cache-Control': 'public, max-age=31536000, immutable', 'Access-Control-Allow-Origin': '*', 'X-Content-Type-Options': 'nosniff',
      // Een svg kan scripts bevatten; los geopend mag hij niets uitvoeren.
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

/** Geeft een eenmalig adres waar de browser een video rechtstreeks naar Cloudflare stuurt. */
export async function createUpload(request: Request, env: Env): Promise<Response> {
  const { name, seconds } = await readJson(request);
  if (typeof seconds !== 'number' || !(seconds > 0) || seconds > MAX_SECONDS) throw new HttpError(400, 'Een video mag maximaal 6 uur duren.');
  // Iets ruimer, omdat browsers de lengte afronden.
  const upload = await requireStream(env).createDirectUpload({
    // Vanaf de eerste seconde dicht, dus ook voordat de video hier is toegevoegd.
    maxDurationSeconds: Math.ceil(seconds) + 5, requireSignedURLs: true, meta: { name: String(name ?? 'Video').slice(0, 200) } });
  return json({ id: upload.id, uploadURL: upload.uploadURL });
}

export function requireStream(env: Env): NonNullable<Env['STREAM']> {
  if (!env.STREAM) throw new HttpError(501, 'De koppeling STREAM ontbreekt in wrangler.jsonc.');
  return env.STREAM;
}
