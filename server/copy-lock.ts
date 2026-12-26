import { cloudflareBase, parseSource } from '../src/core/source';
import { HttpError, json, readJson } from './http';
import { present, type MediaRow } from './library';
import type { Env } from './types';

/**
 * Kopieerslot. De browser krijgt nooit een videolink. Elk stukje video komt via één vast adres binnen,
 * versleuteld met een sleutel die alleen in het geheugen van die ene kijker bestaat.
 */

/** Kort, zodat ingetrokken toegang snel telt. De speler vernieuwt zelf. */
const TICKET_LIFETIME = 10 * 60;
/** Zo lang mag een kijker met dezelfde code doorkijken. */
const VIEWING_LIFETIME = 12 * 3600;
const PART_HOST = 'https://deel.invalid/';
const SOURCE_HOSTS = /(^|\.)(cloudflarestream\.com|videodelivery\.net)$/;
const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

type Bytes = Uint8Array<ArrayBuffer>;

interface Ticket {
  media: string;
  /** Sleutel van deze kijker. */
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

/** Alleen de server kan deze sleutel afleiden. Een nieuw beheertoken maakt alle lopende tickets ongeldig. */
async function serverKey(env: Env): Promise<CryptoKey> {
  if (!env.ADMIN_TOKEN) throw new HttpError(501, 'Stel eerst ADMIN_TOKEN in.');
  return importKey(await crypto.subtle.digest('SHA-256', encoder.encode(`kopieerslot:${env.ADMIN_TOKEN}`)));
}

const seal = async (key: CryptoKey, value: unknown) => toText(await encrypt(key, encoder.encode(JSON.stringify(value))));

async function unseal<T>(key: CryptoKey, text: unknown): Promise<T> {
  try {
    const bytes = toBytes(String(text));
    return JSON.parse(decoder.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, key, bytes.slice(12)))) as T;
  } catch {
    throw new HttpError(403, 'Deze video is niet op te vragen buiten de speler.');
  }
}

/** Spreekt met de browser een sleutel af zonder hem te versturen. */
async function agreeKey(browserKey: unknown): Promise<{ key: Bytes; answer: string }> {
  const algorithm = { name: 'ECDH', namedCurve: 'P-256' } as const;
  let theirs: CryptoKey;
  try {
    theirs = await crypto.subtle.importKey('raw', toBytes(String(browserKey)), algorithm, false, []);
  } catch {
    throw new HttpError(400, 'De sleutel van de speler ontbreekt.');
  }
  const ours = (await crypto.subtle.generateKey(algorithm, false, ['deriveBits'])) as CryptoKeyPair;
  const key = await crypto.subtle.deriveBits({ name: 'ECDH', public: theirs }, ours.privateKey, 256);
  return { key: new Uint8Array(key), answer: toText(new Uint8Array(await crypto.subtle.exportKey('raw', ours.publicKey) as ArrayBuffer)) };
}

const newCode = () => [...crypto.getRandomValues(new Uint8Array(6))].map((byte) => CODE_LETTERS[byte % CODE_LETTERS.length]).join('');
const now = () => Math.floor(Date.now() / 1000);

/** Opent of verlengt het kijken. `viewer` staat in het watermerk en in de lijst met kijkcodes. */
export async function openPlay(request: Request, env: Env, row: MediaRow, viewer: string | null): Promise<Response> {
  if (row.protected !== 1) throw new HttpError(400, 'Deze video heeft geen kopieerslot.');
  const body = await readJson(request);
  const secret = await serverKey(env);
  const { key, answer } = await agreeKey(body.key);

  const earlier = body.ticket ? await unseal<Ticket>(secret, body.ticket) : null;
  const continues = earlier?.media === row.id && now() - earlier.started < VIEWING_LIFETIME;
  const code = continues ? earlier.code : newCode();
  const started = continues ? earlier.started : now();
  if (!continues) await env.DB.prepare('INSERT INTO plays (code, media_id, viewer) VALUES (?1, ?2, ?3)').bind(code, row.id, viewer).run();

  const source = parseSource(present(row).config.src);
  const token = env.STREAM ? await env.STREAM.video(source.id).generateToken({ expiresAt: now() + VIEWING_LIFETIME }) : undefined;
  const expires = now() + TICKET_LIFETIME;
  return json({
    ticket: await seal(secret, { media: row.id, key: toText(key), expires, started, code } satisfies Ticket),
    key: answer,
    manifest: await sealPart(secret, row.id, `${cloudflareBase(source, token)}/manifest/video.m3u8`),
    seconds: TICKET_LIFETIME,
    mark: [viewer, code].filter(Boolean).join(' '),
  });
}

const sealPart = async (secret: CryptoKey, media: string, url: string) => `${PART_HOST}${await seal(secret, { media, url })}`;

/** Vervangt alle adressen in een afspeellijst door versleutelde verwijzingen. */
async function hideAddresses(text: string, base: string, secret: CryptoKey, media: string): Promise<string> {
  const hide = (address: string) => sealPart(secret, media, new URL(address, base).href);
  const lines = await Promise.all(text.split('\n').map(async (line) => {
    if (!line.trim()) return line;
    if (!line.startsWith('#')) return hide(line.trim());
    const address = line.match(/URI="([^"]+)"/)?.[1];
    return address ? line.replace(address, await hide(address)) : line;
  }));
  return lines.join('\n');
}

/** Levert één versleuteld stukje: een afspeellijst, een paar seconden beeld of ondertitels. */
export async function readPart(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  const secret = await serverKey(env);
  const ticket = await unseal<Ticket>(secret, body.ticket);
  if (ticket.expires < now()) throw new HttpError(403, 'Het kijkticket is verlopen.');
  const part = await unseal<{ media: string; url: string }>(secret, body.part);
  if (part.media !== ticket.media || !SOURCE_HOSTS.test(new URL(part.url).hostname)) throw new HttpError(403, 'Dit hoort niet bij deze video.');
  // Ruim genoeg voor dubbele snelheid en spoelen, te krap om de film in één keer leeg te trekken. 503 laat de speler het zo opnieuw proberen.
  if (env.PART_LIMITER && !(await env.PART_LIMITER.limit({ key: ticket.code })).success) throw new HttpError(503, 'Te snel achter elkaar opgevraagd.');

  const range = typeof body.range === 'string' && /^bytes=\d+-\d+$/.test(body.range) ? body.range : null;
  const upstream = await fetch(part.url, range ? { headers: { Range: range } } : {});
  if (!upstream.ok) throw new HttpError(upstream.status === 404 ? 404 : 502, 'De video kon niet worden opgehaald.');
  const data = new URL(part.url).pathname.endsWith('.m3u8')
    ? encoder.encode(await hideAddresses(await upstream.text(), upstream.url || part.url, secret, ticket.media))
    : await upstream.arrayBuffer();
  return new Response(await encrypt(await importKey(toBytes(ticket.key)), data), {
    headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}

/** Zoekt op wie bij een code uit een gelekte opname hoort. */
export async function findPlay(env: Env, code: string): Promise<Response> {
  const play = await env.DB.prepare(`SELECT plays.code, plays.viewer, plays.created_at, media.title FROM plays
    LEFT JOIN media ON media.id = plays.media_id WHERE plays.code = ?1`).bind(code.toUpperCase())
    .first<{ code: string; viewer: string | null; created_at: string; title: string | null }>();
  if (!play) throw new HttpError(404, 'Deze code is niet bekend.');
  return json(play);
}

/** Het stilstaande beeld van een video waarvan de gewone link dicht is. */
export async function readPoster(env: Env, row: MediaRow): Promise<Response> {
  const source = parseSource(present(row).config.src);
  if (row.protected !== 1) throw new HttpError(404, 'Geen beeld gevonden.');
  const token = env.STREAM ? await env.STREAM.video(source.id).generateToken({ expiresAt: now() + 3600 }) : undefined;
  const image = await fetch(`${cloudflareBase(source, token)}/thumbnails/thumbnail.jpg?height=720`);
  if (!image.ok) throw new HttpError(404, 'Geen beeld gevonden.');
  return new Response(image.body, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=3600' } });
}
