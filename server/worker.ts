import { parseSource } from '../src/core/source';
import type { MediaItem } from '../src/core/types';
import { videoPage } from './page';
import type { Context, Env } from './types';

const MAX_BODY = 64_000;
/** Zes uur: lang genoeg voor een lange video met pauzes, kort genoeg om doorgestuurde links te laten verlopen. */
const TOKEN_LIFETIME = 6 * 3600;
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
const ID = /^[\w:./?=&%-]{1,300}$/;

interface MediaRow {
  id: string;
  title: string;
  config: string;
  private: number;
  published: number;
  updated_at: string;
}

export interface WorkerOptions {
  /** Bepaalt wie een afgeschermde video mag zien, bijvoorbeeld door je eigen sessiecookie te controleren. */
  authorize?: (request: Request, mediaId: string, env: Env) => Promise<boolean> | boolean;
}

class HttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

async function readJson(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.length > MAX_BODY) throw new HttpError(413, 'Te veel gegevens.');
  try {
    const value: unknown = JSON.parse(text);
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) return value as Record<string, unknown>;
  } catch {
    // Valt door naar dezelfde foutmelding als een verkeerd type.
  }
  throw new HttpError(400, 'Geen geldige JSON.');
}

async function isAdmin(request: Request, env: Env): Promise<boolean> {
  const given = request.headers.get('Authorization')?.replace(/^Bearer /, '') ?? '';
  if (!env.ADMIN_TOKEN || !given) return false;
  // Vergelijken via een hash voorkomt dat de reactietijd het token verraadt.
  const hash = async (value: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
  const [a, b] = await Promise.all([hash(given), hash(env.ADMIN_TOKEN)]);
  return a.reduce((difference, byte, index) => difference | (byte ^ b[index]!), 0) === 0;
}

const number = (value: unknown, max: number) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max ? value : null;

async function saveView(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  const duration = number(body.duration, 86_400);
  const seconds = number(body.secondsWatched, 864_000);
  const percent = number(body.percentReached, 100);
  const { sessionId, videoId, title, buckets } = body;
  if (typeof sessionId !== 'string' || !/^[\w-]{8,64}$/.test(sessionId) || typeof videoId !== 'string' || !ID.test(videoId)
    || typeof buckets !== 'string' || !/^[01]{100}$/.test(buckets) || duration === null || seconds === null || percent === null) {
    throw new HttpError(400, 'Onvolledig kijkrapport.');
  }
  // Rapporten zijn oplopend; een laat binnengekomen ouder rapport mag een nieuwer niet overschrijven.
  await env.DB.prepare(`INSERT INTO views (session_id, video_id, title, duration, seconds_watched, percent_reached, buckets)
    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
    ON CONFLICT (session_id) DO UPDATE SET duration = ?4, seconds_watched = ?5, percent_reached = ?6, buckets = ?7
    WHERE video_id = ?2 AND seconds_watched <= ?5`)
    .bind(sessionId, videoId, typeof title === 'string' ? title.slice(0, 200) : null, duration, Math.round(seconds), Math.round(percent), buckets).run();
  return new Response(null, { status: 204 });
}

async function saveEmail(request: Request, env: Env, context: Context): Promise<Response> {
  const body = await readJson(request);
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!EMAIL.test(email) || typeof body.videoId !== 'string' || !ID.test(body.videoId)) throw new HttpError(400, 'Ongeldig e-mailadres.');
  await env.DB.prepare('INSERT INTO emails (video_id, email) VALUES (?1, ?2) ON CONFLICT DO NOTHING').bind(body.videoId, email).run();
  if (env.EMAIL_WEBHOOK) {
    context.waitUntil(fetch(env.EMAIL_WEBHOOK, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, videoId: body.videoId }),
    }).then((response) => { if (!response.ok) console.error(`E-mailwebhook gaf status ${response.status}`); }));
  }
  return json({ ok: true });
}

async function readStats(env: Env, url: URL): Promise<Response> {
  const videoId = url.searchParams.get('videoId');
  const day = (name: string, fallback: string) => {
    const value = url.searchParams.get(name);
    return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : fallback;
  };
  const range = [day('from', '0000-01-01'), `${day('to', '9999-12-31')} 23:59:59`];
  const filter = videoId ? 'AND video_id = ?3' : '';
  const values = videoId ? [...range, videoId] : range;
  const [totals, patterns] = await Promise.all([
    env.DB.prepare(`SELECT video_id, MAX(title) AS title, COUNT(*) AS views, SUM(seconds_watched) AS seconds, MAX(duration) AS duration
      FROM views WHERE created_at BETWEEN ?1 AND ?2 ${filter} GROUP BY video_id ORDER BY views DESC LIMIT 200`)
      .bind(...values).all<{ video_id: string; title: string | null; views: number; seconds: number; duration: number }>(),
    env.DB.prepare(`SELECT video_id, buckets, COUNT(*) AS count FROM views WHERE created_at BETWEEN ?1 AND ?2 ${filter} GROUP BY video_id, buckets`)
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

/** Voorkomt dat een spreadsheet een ingevuld adres als formule uitvoert. */
const csvCell = (value: string) => `"${(/^[=+\-@\t\r]/.test(value) ? `'${value}` : value).replace(/"/g, '""')}"`;

async function readEmails(env: Env, asCsv: boolean): Promise<Response> {
  const { results } = await env.DB.prepare('SELECT email, video_id, created_at FROM emails ORDER BY created_at DESC LIMIT 50000')
    .all<{ email: string; video_id: string; created_at: string }>();
  if (!asCsv) return json(results);
  const rows = results.map((row) => [row.email, row.video_id, row.created_at].map(csvCell).join(','));
  return new Response(['email,video,datum', ...rows].join('\r\n'), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="emails.csv"', 'Cache-Control': 'no-store' },
  });
}

const findMedia = (env: Env, id: string) => env.DB.prepare('SELECT * FROM media WHERE id = ?1').bind(id).first<MediaRow>();
const present = (row: MediaRow) => ({
  id: row.id, title: row.title, private: row.private === 1, published: row.published === 1, updatedAt: row.updated_at, config: JSON.parse(row.config) as MediaItem,
});

async function saveMedia(request: Request, env: Env, id: string): Promise<Response> {
  if (!/^[a-z0-9-]{1,80}$/.test(id)) throw new HttpError(400, 'Gebruik in het id alleen kleine letters, cijfers en streepjes.');
  const body = await readJson(request);
  const config = body.config as Partial<MediaItem> | undefined;
  if (typeof body.title !== 'string' || !body.title.trim() || !config?.src) throw new HttpError(400, 'Titel en config.src zijn verplicht.');
  try {
    parseSource(config.src);
  } catch (error) {
    throw new HttpError(400, error instanceof Error ? error.message : 'Ongeldige videolink.');
  }
  await env.DB.prepare(`INSERT INTO media (id, title, config, private, published) VALUES (?1, ?2, ?3, ?4, ?5)
    ON CONFLICT (id) DO UPDATE SET title = ?2, config = ?3, private = ?4, published = ?5, updated_at = datetime('now')`)
    .bind(id, body.title.trim(), JSON.stringify(config), body.private === true ? 1 : 0, body.published === true ? 1 : 0).run();
  return json(present((await findMedia(env, id))!));
}

async function mayWatch(request: Request, env: Env, row: MediaRow, options: WorkerOptions): Promise<boolean> {
  if (row.private === 0) return true;
  return (await options.authorize?.(request, row.id, env)) ?? false;
}

async function createToken(request: Request, env: Env, id: string, options: WorkerOptions): Promise<Response> {
  const row = await findMedia(env, id);
  if (!row || row.published === 0) throw new HttpError(404, 'Video niet gevonden.');
  if (!(await mayWatch(request, env, row, options))) throw new HttpError(403, 'Je hebt geen toegang tot deze video.');
  const expiresAt = Math.floor(Date.now() / 1000) + TOKEN_LIFETIME;
  return json({ token: await streamVideo(env, row).generateToken({ expiresAt }) });
}

function streamVideo(env: Env, row: MediaRow) {
  const source = parseSource(present(row).config.src);
  if (source.type !== 'cloudflare') throw new HttpError(400, "Dit kan alleen met Cloudflare-video's.");
  if (!env.STREAM) throw new HttpError(501, 'De koppeling STREAM ontbreekt in wrangler.jsonc.');
  return env.STREAM.video(source.id);
}

/** Laat Cloudflare ondertitels maken uit het geluid. Ze verschijnen vanzelf in de speler zodra ze klaar zijn. */
async function createCaptions(request: Request, env: Env, id: string): Promise<Response> {
  const { language } = await readJson(request);
  if (typeof language !== 'string' || !/^[a-z]{2}(-[A-Z]{2})?$/.test(language)) throw new HttpError(400, 'Geef de gesproken taal op, zoals "nl".');
  const row = await findMedia(env, id);
  if (!row) throw new HttpError(404, 'Video niet gevonden.');
  return json(await streamVideo(env, row).captions.generate(language), 202);
}

async function route(request: Request, env: Env, context: Context, options: WorkerOptions): Promise<Response> {
  const url = new URL(request.url);
  const [, area, name, id] = url.pathname.split('/').map(decodeURIComponent);
  const call = `${request.method} /${area ?? ''}/${name ?? ''}`;

  if (area === 'v' && name && request.method === 'GET') {
    const row = await findMedia(env, name);
    const admin = await isAdmin(request, env);
    if (!row || (row.published === 0 && !admin)) throw new HttpError(404, 'Video niet gevonden.');
    if (!admin && !(await mayWatch(request, env, row, options))) throw new HttpError(403, 'Je hebt geen toegang tot deze video.');
    return videoPage(row.id, row.title, present(row).config, row.updated_at, url, row.private === 1);
  }

  if (call === 'POST /api/views' || call === 'POST /api/emails') {
    const key = request.headers.get('CF-Connecting-IP') ?? 'onbekend';
    if (env.LIMITER && !(await env.LIMITER.limit({ key })).success) throw new HttpError(429, 'Te veel verzoeken.');
    return name === 'views' ? saveView(request, env) : saveEmail(request, env, context);
  }
  if (call === 'POST /api/token' && id) return createToken(request, env, id, options);
  if (call === 'GET /api/media' && id && !(await isAdmin(request, env))) {
    const row = await findMedia(env, id);
    if (!row || row.published === 0) throw new HttpError(404, 'Video niet gevonden.');
    if (!(await mayWatch(request, env, row, options))) throw new HttpError(403, 'Je hebt geen toegang tot deze video.');
    return json(present(row));
  }

  if (area === 'api') {
    if (!(await isAdmin(request, env))) throw new HttpError(401, 'Beheertoken ontbreekt of klopt niet.');
    if (call === 'GET /api/stats') return readStats(env, url);
    if (call === 'GET /api/emails') return readEmails(env, false);
    if (call === 'GET /api/emails.csv') return readEmails(env, true);
    if (call === 'GET /api/media') {
      if (id) {
        const row = await findMedia(env, id);
        if (!row) throw new HttpError(404, 'Video niet gevonden.');
        return json(present(row));
      }
      const { results } = await env.DB.prepare('SELECT * FROM media ORDER BY updated_at DESC LIMIT 1000').all<MediaRow>();
      return json(results.map(present));
    }
    if (call === 'POST /api/captions' && id) return createCaptions(request, env, id);
    if (call === 'PUT /api/media' && id) return saveMedia(request, env, id);
    if (call === 'DELETE /api/media' && id) {
      await env.DB.prepare('DELETE FROM media WHERE id = ?1').bind(id).run();
      return new Response(null, { status: 204 });
    }
  }
  if (env.ASSETS && request.method === 'GET') return env.ASSETS.fetch(request);
  throw new HttpError(404, 'Niet gevonden.');
}

/** Maakt de Worker. Zonder authorize krijgt niemand toegang tot afgeschermde video's. */
export function createWorker(options: WorkerOptions = {}) {
  return {
    async fetch(request: Request, env: Env, context: Context): Promise<Response> {
      const origin = request.headers.get('Origin');
      const own = new URL(request.url).origin;
      const allowed = origin !== null && (origin === own || (env.ALLOWED_ORIGINS ?? '').split(',').map((item) => item.trim()).includes(origin));
      const cors = new Headers({ Vary: 'Origin' });
      if (allowed) {
        cors.set('Access-Control-Allow-Origin', origin);
        cors.set('Access-Control-Allow-Credentials', 'true');
        cors.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
        cors.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE');
      }
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

      let response: Response;
      try {
        if (origin && !allowed && request.method !== 'GET') throw new HttpError(403, 'Deze website staat niet in ALLOWED_ORIGINS.');
        response = await route(request, env, context, options);
      } catch (error) {
        if (!(error instanceof HttpError)) console.error(error);
        response = error instanceof HttpError ? json({ error: error.message }, error.status) : json({ error: 'Er ging iets mis op de server.' }, 500);
      }
      const result = new Response(response.body, response);
      cors.forEach((value, key) => result.headers.append(key, value));
      return result;
    },
  };
}
