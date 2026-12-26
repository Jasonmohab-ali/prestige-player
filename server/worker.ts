import { parseSource } from '../src/core/source';
import { findPlay, openPlay, readPart, readPoster } from './copy-lock';
import { HttpError, json, readJson } from './http';
import {
  createUpload, deleteStyle, describeSettings, findMedia, listMedia, listStream, listStyles, present, readFile, readSettings, requireStream, resolveMedia,
  saveFile, saveMedia, saveSettings, saveStyle, type MediaRow,
} from './library';
import { videoPage } from './page';
import { isAdmin, signIn, signOut } from './session';
import type { Context, Env } from './types';

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
const ID = /^[\w:./?=&%-]{1,300}$/;

type Access = boolean | { viewer: string };

export interface WorkerOptions {
  /**
   * Bepaalt wie een video voor leden mag zien, bijvoorbeeld door je eigen sessiecookie te controleren.
   * Geef `{ viewer: 'naam@voorbeeld.nl' }` terug om de kijker in het watermerk te zetten.
   */
  authorize?: (request: Request, mediaId: string, env: Env) => Promise<Access> | Access;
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

/** Verwijdert een adres overal, bijvoorbeeld als iemand daarom vraagt. */
async function deleteEmail(request: Request, env: Env): Promise<Response> {
  const { email } = await readJson(request);
  if (typeof email !== 'string') throw new HttpError(400, 'Geef het e-mailadres op.');
  await env.DB.prepare('DELETE FROM emails WHERE email = ?1').bind(email).run();
  await env.DB.prepare('UPDATE plays SET viewer = NULL WHERE lower(viewer) = lower(?1)').bind(email).run();
  return new Response(null, { status: 204 });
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

/** Geeft de video als deze kijker hem mag zien. Een beheerder ziet ook concepten. */
async function openMedia(request: Request, env: Env, id: string, options: WorkerOptions): Promise<{ row: MediaRow; viewer: string | null }> {
  const row = await findMedia(env, id);
  const admin = await isAdmin(request, env);
  if (!row || (row.published === 0 && !admin)) throw new HttpError(404, 'Video niet gevonden.');
  if (row.private !== 1 || admin) return { row, viewer: null };
  const access = await options.authorize?.(request, row.id, env);
  if (!access) throw new HttpError(403, 'Je hebt geen toegang tot deze video.');
  return { row, viewer: access === true ? null : access.viewer.slice(0, 120) };
}

function streamVideo(env: Env, row: MediaRow) {
  const source = parseSource(present(row).config.src);
  if (source.type !== 'cloudflare') throw new HttpError(400, "Dit kan alleen met Cloudflare-video's.");
  return requireStream(env).video(source.id);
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

  if ((area === 'v' || area === 'embed') && name && request.method === 'GET') {
    const { row } = await openMedia(request, env, name, options);
    const page = videoPage(row, (await resolveMedia(env, row, url.origin)).config, url, area === 'embed');
    if (row.protected === 1) page.headers.set('Content-Security-Policy', `frame-ancestors 'self' ${(await allowedSites(env)).join(' ')}`);
    return page;
  }
  if (area === 'poster' && name && request.method === 'GET') {
    const row = await findMedia(env, name);
    if (!row || (row.published === 0 && !(await isAdmin(request, env)))) throw new HttpError(404, 'Geen beeld gevonden.');
    return readPoster(env, row);
  }
  if (area === 'files' && name && request.method === 'GET') return readFile(env, name);
  if (url.pathname === '/' && request.method === 'GET') return Response.redirect(`${url.origin}/beheer/`, 302);

  const visitor = request.headers.get('CF-Connecting-IP') ?? 'onbekend';
  if (call === 'POST /api/login') {
    if (env.LOGIN_LIMITER && !(await env.LOGIN_LIMITER.limit({ key: visitor })).success) throw new HttpError(429, 'Te veel pogingen. Wacht een minuut.');
    return signIn(request, env);
  }
  if (call === 'POST /api/logout') return signOut(request);
  if (call === 'GET /api/session') return json({ signedIn: await isAdmin(request, env) });
  if (call === 'POST /api/views' || call === 'POST /api/emails') {
    if (env.LIMITER && !(await env.LIMITER.limit({ key: visitor })).success) throw new HttpError(429, 'Te veel verzoeken.');
    return name === 'views' ? saveView(request, env) : saveEmail(request, env, context);
  }
  if (call === 'GET /api/player' && id) return json(await resolveMedia(env, (await openMedia(request, env, id, options)).row, url.origin));
  if (call === 'POST /api/play' && id) {
    if (env.LIMITER && !(await env.LIMITER.limit({ key: `play:${visitor}` })).success) throw new HttpError(429, 'Te vaak geopend. Wacht een minuut.');
    const { row, viewer } = await openMedia(request, env, id, options);
    return openPlay(request, env, row, viewer);
  }
  if (call === 'POST /api/part') return readPart(request, env);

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
      return json(await listMedia(env));
    }
    if (call === 'GET /api/plays' && id) return findPlay(env, id);
    if (call === 'POST /api/captions' && id) return createCaptions(request, env, id);
    if (call === 'PUT /api/media' && id) return saveMedia(request, env, id);
    if (call === 'DELETE /api/media' && id) {
      await env.DB.prepare('DELETE FROM media WHERE id = ?1').bind(id).run();
      return new Response(null, { status: 204 });
    }
    if (call === 'DELETE /api/emails') return deleteEmail(request, env);
    if (call === 'GET /api/styles') return listStyles(env);
    if (call === 'PUT /api/styles' && id) return saveStyle(request, env, id);
    if (call === 'DELETE /api/styles' && id) return deleteStyle(env, id);
    if (call === 'GET /api/settings') return describeSettings(env);
    if (call === 'PUT /api/settings') return saveSettings(request, env);
    if (call === 'POST /api/files') return saveFile(request, env);
    if (call === 'GET /api/stream') return listStream(env);
    if (call === 'POST /api/stream') return createUpload(request, env);
  }
  if (env.ASSETS && request.method === 'GET') return env.ASSETS.fetch(request);
  throw new HttpError(404, 'Niet gevonden.');
}

async function allowedSites(env: Env): Promise<string[]> {
  return [...(env.ALLOWED_ORIGINS ?? '').split(',').map((item) => item.trim()).filter(Boolean), ...(await readSettings(env)).sites];
}

async function isAllowedSite(origin: string, own: string, env: Env): Promise<boolean> {
  return origin === own || (await allowedSites(env)).includes(origin);
}

/** Maakt de Worker. Zonder authorize krijgt niemand toegang tot afgeschermde video's. */
export function createWorker(options: WorkerOptions = {}) {
  return {
    async fetch(request: Request, env: Env, context: Context): Promise<Response> {
      const origin = request.headers.get('Origin');
      const own = new URL(request.url).origin;
      const allowed = origin !== null && await isAllowedSite(origin, own, env).catch((error: unknown) => { console.error(error); return false; });
      const cors = new Headers({ Vary: 'Origin' });
      if (allowed) {
        cors.set('Access-Control-Allow-Origin', origin);
        cors.set('Access-Control-Allow-Credentials', 'true');
        cors.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
        cors.set('Access-Control-Max-Age', '600');
        cors.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE');
      }
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

      let response: Response;
      try {
        if (origin && !allowed && request.method !== 'GET') throw new HttpError(403, 'Deze website staat niet in de lijst met toegestane websites.');
        response = await route(request, env, context, options);
      } catch (error) {
        if (!(error instanceof HttpError)) console.error(error);
        response = error instanceof HttpError ? json({ error: error.message }, error.status) : json({ error: 'Er ging iets mis op de server.' }, 500);
      }
      const result = new Response(response.body, response);
      cors.forEach((value, key) => result.headers.set(key, value));
      return result;
    },
  };
}
