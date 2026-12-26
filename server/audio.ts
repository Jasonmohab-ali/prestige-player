import { HttpError, json } from './http';
import { cutMp3, type AudioSegment } from './mp3';
import type { Env } from './types';

const MAX_AUDIO = 60_000_000;

function requireAudio(env: Env): NonNullable<Env['AUDIO']> {
  if (!env.AUDIO) throw new HttpError(501, 'Connect the storage for audio first. The guide explains how.');
  return env.AUDIO;
}

export async function saveAudio(request: Request, env: Env, url: URL): Promise<Response> {
  const storage = requireAudio(env);
  if (Number(request.headers.get('Content-Length') ?? 0) > MAX_AUDIO) throw new HttpError(413, 'An mp3 can be at most 60 MB.');
  const data = await request.arrayBuffer();
  if (data.byteLength > MAX_AUDIO) throw new HttpError(413, 'An mp3 can be at most 60 MB.');
  const segments = cutMp3(new Uint8Array(data));
  const seconds = segments.reduce((sum, [, , length]) => sum + length, 0);
  if (seconds < 1) throw new HttpError(415, 'Choose an mp3 file. Other kinds of audio cannot be locked yet.');
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
  const id = [...hash.slice(0, 16)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  await storage.put(id, data);
  await env.DB.prepare('INSERT INTO audio (id, name, seconds, segments) VALUES (?1, ?2, ?3, ?4) ON CONFLICT DO NOTHING')
    .bind(id, (url.searchParams.get('name') ?? 'Audio').slice(0, 200), seconds, JSON.stringify(segments)).run();
  return json({ url: `${url.origin}/api/audio/${id}.mp3`, seconds });
}

/** Removes the file as soon as no video or audio item uses it anymore. */
export async function dropUnusedAudio(env: Env, id: string): Promise<void> {
  const used = await env.DB.prepare('SELECT id FROM media WHERE instr(config, ?1) > 0 LIMIT 1').bind(`/api/audio/${id}.mp3`).first();
  if (used) return;
  await env.AUDIO?.delete(id);
  await env.DB.prepare('DELETE FROM audio WHERE id = ?1').bind(id).run();
}

export async function readSegments(env: Env, id: string): Promise<AudioSegment[]> {
  const row = await env.DB.prepare('SELECT segments FROM audio WHERE id = ?1').bind(id).first<{ segments: string }>();
  if (!row) throw new HttpError(404, 'The audio could not be found.');
  return JSON.parse(row.segments) as AudioSegment[];
}

export async function readSound(env: Env, id: string, offset: number, length: number): Promise<ArrayBuffer> {
  const part = await requireAudio(env).get(id, { range: { offset, length } });
  if (!part) throw new HttpError(404, 'The audio could not be found.');
  return part.arrayBuffer();
}
