// @vitest-environment node
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { getPlatformProxy } from 'wrangler';
import { signStreamToken } from '../../server/stream-token';
import type { Env } from '../../server/types';
import { createWorker } from '../../server/worker';

const BASE = 'https://video.voorbeeld.nl';
const SITE = 'https://site.voorbeeld.nl';
const CF = 'b236bde30eb07b9d01318940e5fc3eda';
const admin = { Authorization: 'Bearer geheim' };
const worker = createWorker({ authorize: (request) => request.headers.get('Cookie') === 'lid=ja' });
const generateToken = vi.fn(async () => 'kijktoken');
let platform: Awaited<ReturnType<typeof getPlatformProxy<Env>>>;
let env: Env;
const waiting: Array<Promise<unknown>> = [];

const call = (path: string, init: RequestInit = {}, target = worker) =>
  target.fetch(new Request(BASE + path, init), env, { waitUntil: (promise) => waiting.push(promise) });
const put = (id: string, body: unknown) => call(`/api/media/${id}`, { method: 'PUT', headers: admin, body: JSON.stringify(body) });
const view = (sessionId: string, watched: number, extra = {}) => call('/api/views', {
  method: 'POST', headers: { Origin: SITE },
  body: JSON.stringify({ sessionId, videoId: 'les', title: 'Les', duration: 100, secondsWatched: watched, percentReached: watched, buckets: '1'.repeat(watched).padEnd(100, '0'), ...extra }),
});

beforeAll(async () => {
  platform = await getPlatformProxy<Env>({ persist: false });
  const db = platform.env.DB;
  for (const statement of readFileSync('migrations/0001_start.sql', 'utf8').split(';').filter((part) => part.trim())) await db.prepare(statement).run();
  env = {
    DB: db, ADMIN_TOKEN: 'geheim', ALLOWED_ORIGINS: SITE,
    STREAM: { video: () => ({ generateToken, captions: { generate: async (language) => ({ language, status: 'inprogress' }) } }) },
  };
});
afterAll(() => platform.dispose());

describe('beheer', () => {
  it.each(['/api/stats', '/api/emails', '/api/emails.csv', '/api/media'])('%s is dicht zonder token', async (path) => {
    expect((await call(path)).status).toBe(401);
    expect((await call(path, { headers: { Authorization: 'Bearer fout' } })).status).toBe(401);
    expect((await call(path, { headers: admin })).status).toBe(200);
  });
  it('blijft dicht als ADMIN_TOKEN niet is ingesteld', async () => {
    const response = await worker.fetch(new Request(`${BASE}/api/stats`, { headers: { Authorization: 'Bearer ' } }), { ...env, ADMIN_TOKEN: '' }, { waitUntil: () => undefined });
    expect(response.status).toBe(401);
  });
  it('weigert een onbruikbare videolink', async () => {
    expect((await put('fout', { title: 'Fout', config: { src: 'javascript:alert(1)' } })).status).toBe(400);
  });
});

describe('kijkcijfers', () => {
  it('telt kijkers op en houdt per kijker het laatste rapport', async () => {
    expect((await view('kijker-aa', 20)).status).toBe(204);
    await view('kijker-aa', 80);
    await view('kijker-aa', 50);
    await view('kijker-bb', 40);
    const [stats] = (await (await call('/api/stats?videoId=les', { headers: admin })).json()) as Array<Record<string, unknown>>;
    expect(stats).toMatchObject({ videoId: 'les', views: 2, secondsWatched: 120, averagePercent: 60 });
    const retention = stats!.retention as number[];
    expect([retention[0], retention[39], retention[40], retention[79], retention[80]]).toEqual([2, 2, 1, 1, 0]);
  });
  it('filtert op datum', async () => {
    expect(await (await call('/api/stats?to=2000-01-01', { headers: admin })).json()).toEqual([]);
  });
  it('weigert onzin en andere websites', async () => {
    expect((await view('kijker-cc', 10, { buckets: 'x' })).status).toBe(400);
    expect((await view('kijker-cc', 10, { duration: -5 })).status).toBe(400);
    expect((await call('/api/views', { method: 'POST', headers: { Origin: 'https://vreemd.nl' }, body: '{}' })).status).toBe(403);
  });
});

describe('e-mailadressen', () => {
  it('bewaart een adres één keer en maakt de CSV veilig', async () => {
    for (const email of ['Kijker@Voorbeeld.nl', 'kijker@voorbeeld.nl', '=cmd@voorbeeld.nl']) {
      expect((await call('/api/emails', { method: 'POST', body: JSON.stringify({ email, videoId: 'les' }) })).status).toBe(200);
    }
    const csv = await (await call('/api/emails.csv', { headers: admin })).text();
    expect(csv.match(/kijker@voorbeeld\.nl/g)).toHaveLength(1);
    expect(csv).toContain(`"'=cmd@voorbeeld.nl"`);
  });
  it('weigert een ongeldig adres', async () => {
    expect((await call('/api/emails', { method: 'POST', body: JSON.stringify({ email: 'nee', videoId: 'les' }) })).status).toBe(400);
  });
});

describe("video's en toegang", () => {
  it('verbergt een concept en toont een gepubliceerde video', async () => {
    await put('open', { title: 'Open <les>', config: { src: CF, description: '</script><script>alert(1)</script>' } });
    expect((await call('/api/media/open')).status).toBe(404);
    expect((await call('/v/open')).status).toBe(404);
    await put('open', { title: 'Open <les>', published: true, config: { src: CF, description: '</script><script>alert(1)</script>' } });
    expect((await call('/api/media/open')).status).toBe(200);
    const page = await (await call('/v/open')).text();
    expect(page).toContain('<h1>Open &lt;les&gt;</h1>');
    expect(page).not.toContain('<script>alert(1)');
    expect(page).toContain('"@type":"VideoObject"');
  });
  it('geeft alleen leden een token voor een afgeschermde video', async () => {
    await put('leden', { title: 'Leden', published: true, private: true, config: { src: CF } });
    for (const path of ['/v/leden', '/api/media/leden']) expect((await call(path)).status).toBe(403);
    expect((await call('/api/token/leden', { method: 'POST' })).status).toBe(403);
    expect((await call('/api/token/leden', { method: 'POST', headers: { Cookie: 'lid=ja' } }, createWorker())).status).toBe(403);
    const allowed = await call('/api/token/leden', { method: 'POST', headers: { Cookie: 'lid=ja' } });
    expect(await allowed.json()).toEqual({ token: 'kijktoken' });
    expect(await (await call('/v/leden', { headers: { Cookie: 'lid=ja' } })).text()).toContain('noindex');
  });
  it('start automatische ondertitels', async () => {
    const response = await call('/api/captions/open', { method: 'POST', headers: admin, body: '{"language":"nl"}' });
    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({ language: 'nl', status: 'inprogress' });
  });
});

describe('signStreamToken', () => {
  it('maakt een token dat klopt met de publieke sleutel', async () => {
    const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
    const pair = await crypto.subtle.generateKey({ ...algorithm, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['sign', 'verify']);
    const jwk = btoa(JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey)));
    const token = await signStreamToken(CF, { id: 'sleutel', jwk }, { countries: ['NL'] });
    const [header, payload, signature] = token.split('.') as [string, string, string];
    const valid = await crypto.subtle.verify(algorithm.name, pair.publicKey, Buffer.from(signature, 'base64url'), new TextEncoder().encode(`${header}.${payload}`));
    expect(valid).toBe(true);
    expect(JSON.parse(Buffer.from(payload, 'base64url').toString())).toMatchObject({ sub: CF, kid: 'sleutel', accessRules: [{ action: 'allow', country: ['NL'] }, { action: 'block' }] });
  });
});
