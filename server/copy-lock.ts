import { cloudflareBase, parseSource, storedAudioId } from '../src/core/source';
import { readSegments, readSound } from './audio';
import { HttpError, json, readJson } from './http';
import { present, type MediaRow } from './library';
import type { Env } from './types';

/**
 * Copy lock. The browser never receives a video link. Every piece of video arrives through one fixed address,
 * encrypted with a key that exists only in that one viewer's memory.
 */

/** Short, so revoked access takes effect quickly. The player renews it by itself. */
const TICKET_LIFETIME = 10 * 60;
/** How long a viewer may keep watching with the same code. */
const VIEWING_LIFETIME = 12 * 3600;
const PART_HOST = 'https://part.invalid/';
const SOURCE_HOSTS = /(^|\.)(cloudflarestream\.com|videodelivery\.net)$/;
const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

type Bytes = Uint8Array<ArrayBuffer>;

interface Ticket {
  media: string;
  /** This viewer's key. */
  key: string;
  expires: number;
  started: number;
  code: string;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toText(bytes: Bytes): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function toBytes(text: string): Bytes {
  return Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (character) => character.charCodeAt(0));
}

const importKey = (raw: BufferSource) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);

async function encrypt(key: CryptoKey, data: BufferSource): Promise<Bytes> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const secret = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, data));
  const result = new Uint8Array(iv.length + secret.length);
  result.set(iv);
  result.set(secret, iv.length);
  return result;
}

/** Only the server can derive this key. A new admin token invalidates all running tickets. */
async function serverKey(env: Env): Promise<CryptoKey> {
  if (!env.ADMIN_TOKEN) throw new HttpError(501, 'Set ADMIN_TOKEN first.');
  return importKey(await crypto.subtle.digest('SHA-256', encoder.encode(`copy-lock:${env.ADMIN_TOKEN}`)));
}

const seal = async (key: CryptoKey, value: unknown) => toText(await encrypt(key, encoder.encode(JSON.stringify(value))));

async function unseal<T>(key: CryptoKey, text: unknown): Promise<T> {
  try {
    const bytes = toBytes(String(text));
    return JSON.parse(decoder.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, key, bytes.slice(12)))) as T;
  } catch {
    throw new HttpError(403, 'This video cannot be requested outside the player.');
  }
}

/** Agrees on a key with the browser without sending it. */
async function agreeKey(browserKey: unknown): Promise<{ key: Bytes; answer: string }> {
  const algorithm = { name: 'ECDH', namedCurve: 'P-256' } as const;
  let theirs: CryptoKey;
  try {
    theirs = await crypto.subtle.importKey('raw', toBytes(String(browserKey)), algorithm, false, []);
  } catch {
    throw new HttpError(400, "The player's key is missing.");
  }
  const ours = (await crypto.subtle.generateKey(algorithm, false, ['deriveBits'])) as CryptoKeyPair;
  const key = await crypto.subtle.deriveBits({ name: 'ECDH', public: theirs }, ours.privateKey, 256);
  return { key: new Uint8Array(key), answer: toText(new Uint8Array(await crypto.subtle.exportKey('raw', ours.publicKey) as ArrayBuffer)) };
}

const newCode = () => [...crypto.getRandomValues(new Uint8Array(6))].map((byte) => CODE_LETTERS[byte % CODE_LETTERS.length]).join('');
const now = () => Math.floor(Date.now() / 1000);

/** Starts or extends viewing. `viewer` appears in the watermark and in the list of viewer codes. */
export async function openPlay(request: Request, env: Env, row: MediaRow, viewer: string | null): Promise<Response> {
  if (row.protected !== 1) throw new HttpError(400, 'This video has no copy lock.');
  const body = await readJson(request);
  const secret = await serverKey(env);
  const { key, answer } = await agreeKey(body.key);

  const earlier = body.ticket ? await unseal<Ticket>(secret, body.ticket) : null;
  const continues = earlier?.media === row.id && now() - earlier.started < VIEWING_LIFETIME;
  const code = continues ? earlier.code : newCode();
  const started = continues ? earlier.started : now();
  if (!continues) await env.DB.prepare('INSERT INTO plays (code, media_id, viewer) VALUES (?1, ?2, ?3)').bind(code, row.id, viewer).run();

  const expires = now() + TICKET_LIFETIME;
  return json({
    ticket: await seal(secret, { media: row.id, key: toText(key), expires, started, code } satisfies Ticket),
    key: answer,
    manifest: await sealPart(secret, { media: row.id, ...(await manifestOf(env, row)) }),
    seconds: TICKET_LIFETIME,
    mark: [viewer, code].filter(Boolean).join(' '),
  });
}

/** One piece: an address at Cloudflare, or a stretch of uploaded audio. Audio without a stretch is its table of contents. */
type Part = { media: string } & ({ url: string } | { audio: string; offset?: number; size?: number });

const sealPart = async (secret: CryptoKey, part: Part) => `${PART_HOST}${await seal(secret, part)}`;

async function manifestOf(env: Env, row: MediaRow): Promise<{ url: string } | { audio: string }> {
  const { src } = present(row).config;
  const audio = storedAudioId(src);
  if (audio) return { audio };
  const source = parseSource(src);
  const token = env.STREAM ? await env.STREAM.video(source.id).generateToken({ expiresAt: now() + VIEWING_LIFETIME }) : undefined;
  return { url: `${cloudflareBase(source, token)}/manifest/video.m3u8` };
}

async function readAudio(env: Env, secret: CryptoKey, part: { media: string; audio: string; offset?: number; size?: number }): Promise<BufferSource> {
  const { media, audio, offset, size } = part;
  if (offset !== undefined && size !== undefined) return readSound(env, audio, offset, size);
  const segments = await readSegments(env, audio);
  const lines = await Promise.all(segments.map(async ([start, length, seconds]) => `#EXTINF:${seconds},\n${await sealPart(secret, { media, audio, offset: start, size: length })}`));
  return encoder.encode(['#EXTM3U', '#EXT-X-VERSION:3', '#EXT-X-TARGETDURATION:11', '#EXT-X-PLAYLIST-TYPE:VOD', ...lines, '#EXT-X-ENDLIST'].join('\n'));
}

/** Replaces every address in a playlist with an encrypted reference. */
async function hideAddresses(text: string, base: string, secret: CryptoKey, media: string): Promise<string> {
  const hide = (address: string) => sealPart(secret, { media, url: new URL(address, base).href });
  const lines = await Promise.all(text.split('\n').map(async (line) => {
    if (!line.trim()) return line;
    if (!line.startsWith('#')) return hide(line.trim());
    const address = line.match(/URI="([^"]+)"/)?.[1];
    return address ? line.replace(address, await hide(address)) : line;
  }));
  return lines.join('\n');
}

/** Delivers one encrypted piece: a playlist, a few seconds of video or captions. */
export async function readPart(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  const secret = await serverKey(env);
  const ticket = await unseal<Ticket>(secret, body.ticket);
  if (ticket.expires < now()) throw new HttpError(403, 'The viewing ticket has expired.');
  const part = await unseal<Part>(secret, body.part);
  if (part.media !== ticket.media || ('url' in part && !SOURCE_HOSTS.test(new URL(part.url).hostname))) throw new HttpError(403, 'This does not belong to this video.');
  // Wide enough for double speed and seeking, too tight to drain the video in one go. A 503 makes the player retry shortly.
  if (env.PART_LIMITER && !(await env.PART_LIMITER.limit({ key: ticket.code })).success) throw new HttpError(503, 'Requested too quickly.');

  const data = 'audio' in part ? await readAudio(env, secret, part) : await readVideo(secret, part, body.range);
  return new Response(await encrypt(await importKey(toBytes(ticket.key)), data), {
    headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}

async function readVideo(secret: CryptoKey, part: { media: string; url: string }, wanted: unknown): Promise<BufferSource> {
  const range = typeof wanted === 'string' && /^bytes=\d+-\d+$/.test(wanted) ? wanted : null;
  const upstream = await fetch(part.url, range ? { headers: { Range: range } } : {});
  if (!upstream.ok) throw new HttpError(upstream.status === 404 ? 404 : 502, 'The video could not be fetched.');
  return new URL(part.url).pathname.endsWith('.m3u8')
    ? encoder.encode(await hideAddresses(await upstream.text(), upstream.url || part.url, secret, part.media))
    : upstream.arrayBuffer();
}

/** Looks up who a code from a leaked recording belongs to. */
export async function findPlay(env: Env, code: string): Promise<Response> {
  const play = await env.DB.prepare(`SELECT plays.code, plays.viewer, plays.created_at, media.title FROM plays
    LEFT JOIN media ON media.id = plays.media_id WHERE plays.code = ?1`).bind(code.toUpperCase())
    .first<{ code: string; viewer: string | null; created_at: string; title: string | null }>();
  if (!play) throw new HttpError(404, 'This code is unknown.');
  return json(play);
}

/** The poster image of a video whose regular link is closed. */
export async function readPoster(env: Env, row: MediaRow): Promise<Response> {
  const source = parseSource(present(row).config.src);
  if (row.protected !== 1 || source.type !== 'cloudflare') throw new HttpError(404, 'No image found.');
  const token = env.STREAM ? await env.STREAM.video(source.id).generateToken({ expiresAt: now() + 3600 }) : undefined;
  const image = await fetch(`${cloudflareBase(source, token)}/thumbnails/thumbnail.jpg?height=720`);
  if (!image.ok) throw new HttpError(404, 'No image found.');
  return new Response(image.body, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=3600' } });
}
