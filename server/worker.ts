import { parseSource } from '../src/core/source';
import { saveAudio } from './audio';
import { findPlay, openPlay, readPart, readPoster } from './copy-lock';
import { HttpError, json, readJson } from './http';
import {
  allowedSites, createUpload, deleteMedia, deleteStyle, describeSettings, findMedia, listMedia, listStream, listStyles, present, readFile, requireStream, resolveMedia,
  saveFile, saveMedia, saveSettings, saveStyle, type MediaRow,
  readSettings,
} from './library';
import { countMails, readSeat, sendDueMails, sendTestMail, stopMails } from './mail';
import { playlistPage, videoPage } from './page';
import { readQuestions, saveQuestion } from './questions';
import { deletePlaylist, listPlaylists, openPlaylist, savePlaylist } from './playlists';
import { isAdmin, signIn, signOut } from './session';
import { robots, videoSitemap } from './sitemap';
import type { Context, Env } from './types';
import { requireStarted } from './webinar';
import { deleteViewer, listSessions, listViewers, readEmails, readStats, readViewer, saveEmail, saveView } from './viewers';

type Access = boolean | { viewer: string };

export interface WorkerOptions {
  /**
   * Decides who may watch a members-only video, for example by checking your own session cookie.
   * Return `{ viewer: 'name@example.com' }` to put the viewer in the watermark.
   */
  authorize?: (request: Request, mediaId: string, env: Env) => Promise<Access> | Access;
}

/** Returns the video if this viewer may see it. An administrator also sees drafts. */
async function openMedia(request: Request, env: Env, id: string, options: WorkerOptions): Promise<{ row: MediaRow; viewer: string | null }> {
  const row = await findMedia(env, id);
  const admin = await isAdmin(request, env);
  if (!row || (row.published === 0 && !admin)) throw new HttpError(404, 'Video not found.');
  if (row.private !== 1 || admin) return { row, viewer: null };
  const access = await options.authorize?.(request, row.id, env);
  if (!access) throw new HttpError(403, 'You do not have access to this video.');
  return { row, viewer: access === true ? null : access.viewer.slice(0, 120) };
}

function streamVideo(env: Env, row: MediaRow) {
  const source = parseSource(present(row).config.src);
  if (source.type !== 'cloudflare') throw new HttpError(400, 'This only works with Cloudflare videos.');
  return requireStream(env).video(source.id);
}

/** Has Cloudflare create captions from the sound. They appear in the player by themselves once they are ready. */
async function createCaptions(request: Request, env: Env, id: string): Promise<Response> {
  const { language } = await readJson(request);
  if (typeof language !== 'string' || !/^[a-z]{2}(-[A-Z]{2})?$/.test(language)) throw new HttpError(400, 'Provide the spoken language, such as "en".');
  const row = await findMedia(env, id);
  if (!row) throw new HttpError(404, 'Video not found.');
  return json(await streamVideo(env, row).captions.generate(language), 202);
}

/** An empty playlist entry instead of an error for a video this viewer may not see. */
const maySee = (request: Request, env: Env, options: WorkerOptions) => (row: MediaRow) =>
  openMedia(request, env, row.id, options).then(() => true, (error: unknown) => { if (error instanceof HttpError) return false; throw error; });

async function route(request: Request, env: Env, context: Context, options: WorkerOptions): Promise<Response> {
  const url = new URL(request.url);
  const [, area, name, id] = url.pathname.split('/').map(decodeURIComponent);
  const call = `${request.method} /${area ?? ''}/${name ?? ''}`;

  if ((area === 'v' || area === 'embed') && name && request.method === 'GET') {
    const { row } = await openMedia(request, env, name, options);
    const page = videoPage(row, (await resolveMedia(env, row, url.origin)).config, url, area === 'embed', (await readSettings(env)).tags);
    if (row.protected === 1) page.headers.set('Content-Security-Policy', `frame-ancestors 'self' ${(await allowedSites(env)).join(' ')}`);
    return page;
  }
  if ((area === 'list' || area === 'embed-list') && name && request.method === 'GET') {
    const playlist = await openPlaylist(env, name, url.origin, await isAdmin(request, env), maySee(request, env, options));
    const page = playlistPage(playlist, area === 'embed-list', playlist.items.some((item) => item.private) ? null : (await readSettings(env)).tags);
    if (playlist.items.some((item) => item.protected)) page.headers.set('Content-Security-Policy', `frame-ancestors 'self' ${(await allowedSites(env)).join(' ')}`);
    return page;
  }
  if (url.pathname === '/sitemap.xml' && request.method === 'GET') return videoSitemap(env, url.origin);
  if (url.pathname === '/robots.txt' && request.method === 'GET') return robots(url.origin);
  if (area === 'poster' && name && request.method === 'GET') {
    const row = await findMedia(env, name);
    if (!row || (row.published === 0 && !(await isAdmin(request, env)))) throw new HttpError(404, 'No image found.');
    return readPoster(env, row);
  }
  if (area === 'files' && name && request.method === 'GET') return readFile(env, name, id);
  if (area === 'stop' && name && (request.method === 'GET' || request.method === 'POST')) return stopMails(request, env, name);
  if (url.pathname === '/' && request.method === 'GET') return Response.redirect(`${url.origin}/admin/`, 302);

  const visitor = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  if (call === 'POST /api/login') {
    if (env.LOGIN_LIMITER && !(await env.LOGIN_LIMITER.limit({ key: visitor })).success) throw new HttpError(429, 'Too many attempts. Wait a minute.');
    return signIn(request, env);
  }
  if (call === 'POST /api/logout') return signOut(request);
  if (call === 'GET /api/session') return json({ signedIn: await isAdmin(request, env) });
  if (call === 'POST /api/views' || call === 'POST /api/emails') {
    if (env.LIMITER && !(await env.LIMITER.limit({ key: visitor })).success) throw new HttpError(429, 'Too many requests.');
    return name === 'views' ? saveView(request, env, context, async (videoId) => (await openMedia(request, env, videoId, options).catch(() => null))?.viewer ?? null) : saveEmail(request, env, context);
  }
  if (call === 'POST /api/questions') {
    if (env.LIMITER && !(await env.LIMITER.limit({ key: `question:${visitor}` })).success) throw new HttpError(429, 'Too many requests.');
    return saveQuestion(request, env);
  }
  if (call === 'GET /api/seat' && id) {
    if (env.LIMITER && !(await env.LIMITER.limit({ key: `seat:${visitor}` })).success) throw new HttpError(429, 'Too many requests.');
    return readSeat(env, id);
  }
  if (call === 'GET /api/player' && id) return json(await resolveMedia(env, (await openMedia(request, env, id, options)).row, url.origin));
  if (call === 'GET /api/playlist' && id) return json(await openPlaylist(env, id, url.origin, await isAdmin(request, env), maySee(request, env, options)));
  if (call === 'POST /api/play' && id) {
    if (env.LIMITER && !(await env.LIMITER.limit({ key: `play:${visitor}` })).success) throw new HttpError(429, 'Opened too often. Wait a minute.');
    const { row, viewer } = await openMedia(request, env, id, options);
    if (!(await isAdmin(request, env))) await requireStarted(env, row);
    return openPlay(request, env, row, viewer);
  }
  if (call === 'POST /api/part') return readPart(request, env);

  if (area === 'api') {
    if (!(await isAdmin(request, env))) throw new HttpError(401, 'Admin token is missing or incorrect.');
    if (call === 'GET /api/stats') return readStats(env, url);
    if (call === 'GET /api/emails') return readEmails(env, false);
    if (call === 'GET /api/emails.csv') return readEmails(env, true);
    if (call === 'GET /api/questions') return readQuestions(env, url, false);
    if (call === 'GET /api/questions.csv') return readQuestions(env, url, true);
    if (call === 'GET /api/media') {
      if (id) {
        const row = await findMedia(env, id);
        if (!row) throw new HttpError(404, 'Video not found.');
        return json(present(row));
      }
      return json(await listMedia(env));
    }
    if (call === 'GET /api/plays' && id) return findPlay(env, id);
    if (call === 'POST /api/captions' && id) return createCaptions(request, env, id);
    if (call === 'PUT /api/media' && id) return saveMedia(request, env, id);
    if (call === 'DELETE /api/media' && id) return deleteMedia(env, id);
    if (call === 'GET /api/sessions') return listSessions(env);
    if (call === 'GET /api/mails' && id) return countMails(env, id);
    if (call === 'POST /api/mails' && id) return sendTestMail(request, env, id);
    if (call === 'GET /api/viewers') return url.searchParams.has('viewer') ? readViewer(env, url.searchParams.get('viewer')!) : listViewers(env);
    if (call === 'DELETE /api/viewers') return deleteViewer(request, env);
    if (call === 'GET /api/playlists') return listPlaylists(env);
    if (call === 'PUT /api/playlists' && id) return savePlaylist(request, env, id);
    if (call === 'DELETE /api/playlists' && id) return deletePlaylist(env, id);
    if (call === 'POST /api/audio') return saveAudio(request, env, url);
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
  throw new HttpError(404, 'Not found.');
}

async function isAllowedSite(origin: string, own: string, env: Env): Promise<boolean> {
  return origin === own || (await allowedSites(env)).includes(origin);
}

/** Creates the Worker. Without authorize nobody gets access to private videos. */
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
        if (origin && !allowed && request.method !== 'GET') throw new HttpError(403, 'This website is not in the list of allowed websites.');
        response = await route(request, env, context, options);
      } catch (error) {
        if (!(error instanceof HttpError)) console.error(error);
        response = error instanceof HttpError ? json({ error: error.message }, error.status) : json({ error: 'Something went wrong on the server.' }, 500);
      }
      const result = new Response(response.body, response);
      cors.forEach((value, key) => result.headers.set(key, value));
      return result;
    },
    /** Sends the emails that are due. Runs on the schedule in wrangler.jsonc. */
    async scheduled(_event: unknown, env: Env, _context: Context): Promise<void> {
      await sendDueMails(env);
    },
  };
}
