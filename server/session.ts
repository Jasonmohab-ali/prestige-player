import { HttpError, json, readJson } from './http';
import type { Env } from './types';

const COOKIE = 'prestige_beheer';
const LIFETIME = 12 * 3600;
const encoder = new TextEncoder();

/** Vergelijken via een hash voorkomt dat de reactietijd de geheime waarde verraadt. */
async function same(given: string, expected: string): Promise<boolean> {
  const hash = async (value: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value)));
  const [a, b] = await Promise.all([hash(given), hash(expected)]);
  return a.reduce((difference, byte, index) => difference | (byte ^ b[index]!), 0) === 0;
}

/** Ondertekend met het beheertoken: een nieuw token logt meteen iedereen uit. */
async function sign(expires: number, env: Env): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(env.ADMIN_TOKEN), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(`beheer:${expires}`)));
  return `${expires}.${[...signature].map((byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}

async function hasSession(request: Request, env: Env): Promise<boolean> {
  // De cookie telt alleen op het eigen adres. Een toegelaten website mag meten, maar niet beheren.
  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin) return false;
  const value = request.headers.get('Cookie')?.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`))?.[1];
  const expires = Number(value?.split('.')[0]);
  if (!value || !Number.isSafeInteger(expires) || expires < Date.now() / 1000) return false;
  return same(value, await sign(expires, env));
}

export async function isAdmin(request: Request, env: Env): Promise<boolean> {
  if (!env.ADMIN_TOKEN) return false;
  const given = request.headers.get('Authorization')?.replace(/^Bearer /, '');
  return given ? same(given, env.ADMIN_TOKEN) : hasSession(request, env);
}

function cookie(request: Request, value: string, maxAge: number): string {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

export async function signIn(request: Request, env: Env): Promise<Response> {
  if (!env.ADMIN_TOKEN) throw new HttpError(501, 'Stel eerst het wachtwoord in met: wrangler secret put ADMIN_TOKEN');
  const { password } = await readJson(request);
  if (typeof password !== 'string' || !(await same(password, env.ADMIN_TOKEN))) throw new HttpError(401, 'Dit wachtwoord klopt niet.');
  const response = json({ signedIn: true });
  response.headers.set('Set-Cookie', cookie(request, await sign(Math.floor(Date.now() / 1000) + LIFETIME, env), LIFETIME));
  return response;
}

export function signOut(request: Request): Response {
  const response = json({ signedIn: false });
  response.headers.set('Set-Cookie', cookie(request, '', 0));
  return response;
}
