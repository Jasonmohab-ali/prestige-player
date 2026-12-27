import { HttpError, json, readJson } from './http';
import { checkSlug, findMedia, readSettings, resolveMedia, type MediaRow } from './library';
import type { Env } from './types';

const MAX_ITEMS = 200;

export interface PlaylistConfig {
  /** Ids of the videos, in order. */
  items: string[];
  autoAdvance: boolean;
  /** Seconds to count down to the next video. */
  countdown: number;
}

export interface PlaylistRow {
  id: string;
  title: string;
  config: string;
  published: number;
  updated_at: string;
}

const present = (row: PlaylistRow) => ({ id: row.id, title: row.title, published: row.published === 1, updatedAt: row.updated_at, config: JSON.parse(row.config) as PlaylistConfig });

export const findPlaylist = (env: Env, id: string) => env.DB.prepare('SELECT * FROM playlists WHERE id = ?1').bind(id).first<PlaylistRow>();

export async function listPlaylists(env: Env): Promise<Response> {
  const { results } = await env.DB.prepare('SELECT * FROM playlists ORDER BY updated_at DESC LIMIT 500').all<PlaylistRow>();
  return json(results.map(present));
}

export async function savePlaylist(request: Request, env: Env, id: string): Promise<Response> {
  checkSlug(id);
  const { title, config, published } = await readJson(request);
  const { items, autoAdvance, countdown } = (config ?? {}) as Partial<Record<keyof PlaylistConfig, unknown>>;
  if (typeof title !== 'string' || !title.trim()) throw new HttpError(400, 'Give the playlist a title.');
  if (!Array.isArray(items) || items.length > MAX_ITEMS || !items.every((item) => typeof item === 'string')) throw new HttpError(400, `A playlist holds at most ${MAX_ITEMS} videos.`);
  const clean: PlaylistConfig = {
    items: [...new Set(items as string[])], autoAdvance: autoAdvance !== false,
    countdown: typeof countdown === 'number' && countdown >= 0 && countdown <= 60 ? Math.round(countdown) : 5,
  };
  await env.DB.prepare(`INSERT INTO playlists (id, title, config, published) VALUES (?1, ?2, ?3, ?4)
    ON CONFLICT (id) DO UPDATE SET title = ?2, config = ?3, published = ?4, updated_at = datetime('now')`)
    .bind(id, title.trim(), JSON.stringify(clean), published === true ? 1 : 0).run();
  return json(present((await findPlaylist(env, id))!));
}

export async function deletePlaylist(env: Env, id: string): Promise<Response> {
  await env.DB.prepare('DELETE FROM playlists WHERE id = ?1').bind(id).run();
  return new Response(null, { status: 204 });
}

/** The playlist with only the videos this viewer may see. Removed videos and drafts drop out by themselves. */
export async function openPlaylist(env: Env, id: string, origin: string, admin: boolean, maySee: (row: MediaRow) => Promise<boolean>) {
  const row = await findPlaylist(env, id);
  if (!row || (row.published === 0 && !admin)) throw new HttpError(404, 'Playlist not found.');
  const { config, ...playlist } = present(row);
  const found = await Promise.all(config.items.map((item) => findMedia(env, item)));
  const visible: MediaRow[] = [];
  for (const media of found) if (media && await maySee(media)) visible.push(media);
  return {
    id: playlist.id, title: playlist.title, autoAdvance: config.autoAdvance, countdown: config.countdown, language: (await readSettings(env)).language,
    items: await Promise.all(visible.map(async (media) => {
      const { id: mediaId, title, config: item, protected: isProtected, private: isPrivate } = await resolveMedia(env, media, origin);
      return { id: mediaId, title, config: item, protected: isProtected, private: isPrivate };
    })),
  };
}
