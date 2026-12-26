// @vitest-environment node
import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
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
const update = vi.fn(async (_changes: { requireSignedURLs: boolean }) => undefined);
const stream = { videos: { list: async () => [] }, createDirectUpload: async () => ({ id: 'nieuw', uploadURL: 'https://upload.voorbeeld.nl' }) };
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

interface Opened { ticket: string; manifest: string; mark: string; secret: CryptoKey }
const newKeys = () => crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey']);
const encode = (bytes: ArrayBuffer) => Buffer.from(bytes).toString('base64url');
const post = (id: string, body: unknown, headers = {}, target = worker) => call(`/api/play/${id}`, { method: 'POST', headers, body: JSON.stringify(body) }, target);
const open = async (id: string, headers = {}, extra = {}, target = worker) => post(id, { key: encode(await crypto.subtle.exportKey('raw', (await newKeys()).publicKey)), ...extra }, headers, target);
/** Doet wat de speler doet: sleutel afspreken en het ticket bewaren. */
async function openPlay(id: string, headers = {}, extra = {}, target = worker): Promise<Opened> {
  const keys = await newKeys();
  const response = await post(id, { key: encode(await crypto.subtle.exportKey('raw', keys.publicKey)), ...extra }, headers, target);
  expect(response.status).toBe(200);
  const answer = (await response.json()) as { ticket: string; manifest: string; mark: string; key: string };
  const theirs = await crypto.subtle.importKey('raw', Buffer.from(answer.key, 'base64url'), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  return { ...answer, secret: await crypto.subtle.deriveKey({ name: 'ECDH', public: theirs }, keys.privateKey, { name: 'AES-GCM', length: 256 }, false, ['decrypt']) };
}

beforeAll(async () => {
  platform = await getPlatformProxy<Env>({ persist: false });
  const db = platform.env.DB;
  for (const statement of ['0001_start', '0002_beheer', '0003_kopieerslot'].flatMap((name) => readFileSync(`migrations/${name}.sql`, 'utf8').split(';')).filter((part) => part.trim())) await db.prepare(statement).run();
  env = {
    DB: db, ADMIN_TOKEN: 'geheim', ALLOWED_ORIGINS: SITE,
    STREAM: { ...stream, video: () => ({ generateToken, update, captions: { generate: async (language) => ({ language, status: 'inprogress' }) } }) },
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
  it('schermt alleen Cloudflare-video\'s af', async () => {
    expect((await put('loom', { title: 'Loom', private: true, config: { src: 'https://youtu.be/aqz-KE-bpKQ' } })).status).toBe(400);
  });
  it('verbergt een concept en toont een gepubliceerde video', async () => {
    await put('open', { title: 'Open <les>', config: { src: CF, description: '</script><script>alert(1)</script>' } });
    expect((await call('/api/player/open')).status).toBe(404);
    expect((await call('/v/open')).status).toBe(404);
    await put('open', { title: 'Open <les>', published: true, config: { src: CF, description: '</script><script>alert(1)</script>' } });
    expect((await call('/api/player/open')).status).toBe(200);
    const page = await (await call('/v/open')).text();
    expect(page).toContain('<h1>Open &lt;les&gt;</h1>');
    expect(page).not.toContain('<script>alert(1)');
    expect(page).toContain('"@type":"VideoObject"');
  });
  it('laat alleen leden een video voor leden openen', async () => {
    await put('leden', { title: 'Leden', published: true, private: true, config: { src: CF } });
    for (const path of ['/v/leden', '/api/player/leden']) expect((await call(path)).status).toBe(403);
    expect(update).toHaveBeenLastCalledWith({ requireSignedURLs: true });
    expect((await open('leden')).status).toBe(403);
    expect((await open('leden', { Cookie: 'lid=ja' }, {}, createWorker())).status).toBe(403);
    expect((await open('leden', { Cookie: 'lid=ja' })).status).toBe(200);
    expect(await (await call('/v/leden', { headers: { Cookie: 'lid=ja' } })).text()).toContain('noindex');
  });
  it('start automatische ondertitels', async () => {
    const response = await call('/api/captions/open', { method: 'POST', headers: admin, body: '{"language":"nl"}' });
    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({ language: 'nl', status: 'inprogress' });
  });
});

describe('kopieerslot', () => {
  const master = '#EXTM3U\n#EXT-X-MEDIA:TYPE=AUDIO,URI="stream_geluid.m3u8"\nstream_beeld.m3u8\n';
  const read = async (opened: Opened, part: string, extra = {}) => {
    const response = await call('/api/part', { method: 'POST', body: JSON.stringify({ ticket: opened.ticket, part: part.split('/').pop(), ...extra }) });
    return { status: response.status, data: new Uint8Array(await response.arrayBuffer()) };
  };
  afterEach(() => { vi.restoreAllMocks(); });

  it('geeft nergens een videolink prijs', async () => {
    await put('slot', { title: 'Slot', published: true, protected: true, config: { src: CF } });
    const config = await (await call('/api/player/slot')).text();
    const page = await (await call('/v/slot')).text();
    for (const text of [config, page]) {
      expect(text).toContain('/api/play/slot');
      expect(text).not.toContain(CF);
      expect(text).not.toContain('cloudflarestream');
    }
    expect((await call('/api/token/slot', { method: 'POST', headers: admin })).status).toBe(404);
    expect((await call('/embed/slot')).headers.get('Content-Security-Policy')).toContain(`frame-ancestors 'self' ${SITE}`);
  });
  it('levert stukjes alleen versleuteld en zonder leesbare adressen', async () => {
    const upstream = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(master));
    const opened = await openPlay('slot');
    expect(JSON.stringify(opened)).not.toMatch(/kijktoken|cloudflare/);
    const { status, data } = await read(opened, opened.manifest);
    expect(status).toBe(200);
    expect(String(upstream.mock.calls[0]![0])).toContain('/kijktoken/manifest/video.m3u8');
    expect(new TextDecoder().decode(data)).not.toContain('EXTM3U');
    const playlist = new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.slice(0, 12) }, opened.secret, data.slice(12)));
    expect(playlist).toContain('#EXTM3U');
    expect(playlist).not.toContain('stream_');
    expect(playlist.match(/https:\/\/deel\.invalid\//g)).toHaveLength(2);
    await read(opened, playlist.trim().split('\n').at(-1)!, { range: 'bytes=0-99' });
    expect(String(upstream.mock.calls[1]![0])).toMatch(/kijktoken\/manifest\/stream_beeld\.m3u8$/);
    expect(upstream.mock.calls[1]![1]).toEqual({ headers: { Range: 'bytes=0-99' } });
  });
  it('weigert verlopen tickets, andermans stukjes en zelfgemaakte verwijzingen', async () => {
    const upstream = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(master));
    await put('ander', { title: 'Ander', published: true, protected: true, config: { src: CF } });
    const [slot, ander] = [await openPlay('slot'), await openPlay('ander')];
    expect((await read(slot, ander.manifest)).status).toBe(403);
    expect((await read(slot, 'zelfgemaakt')).status).toBe(403);
    expect((await read({ ...slot, ticket: 'zelfgemaakt' }, slot.manifest)).status).toBe(403);
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 11 * 60_000);
    expect((await read(slot, slot.manifest)).status).toBe(403);
    expect(upstream).not.toHaveBeenCalled();
  });
  it('houdt bij verlengen dezelfde kijkcode en vindt de kijker terug', async () => {
    const lid = createWorker({ authorize: () => ({ viewer: 'lid@voorbeeld.nl' }) });
    const first = await openPlay('leden', {}, {}, lid);
    const second = await openPlay('leden', {}, { ticket: first.ticket }, lid);
    expect(first.mark).toMatch(/^lid@voorbeeld\.nl [A-Z2-9]{6}$/);
    expect(second.mark).toBe(first.mark);
    expect((await openPlay('leden', {}, {}, lid)).mark).not.toBe(first.mark);
    const code = first.mark.split(' ')[1]!;
    expect((await call(`/api/plays/${code}`)).status).toBe(401);
    expect(await (await call(`/api/plays/${code.toLowerCase()}`, { headers: admin })).json()).toMatchObject({ viewer: 'lid@voorbeeld.nl', title: 'Leden' });
  });
  it('remt wie de video in één keer leeg wil trekken', async () => {
    const opened = await openPlay('slot');
    const busy = { ...env, PART_LIMITER: { limit: async () => ({ success: false }) } };
    const response = await worker.fetch(new Request(`${BASE}/api/part`, { method: 'POST', body: JSON.stringify({ ticket: opened.ticket, part: opened.manifest.split('/').pop() }) }), busy, { waitUntil: () => undefined });
    expect(response.status).toBe(503);
  });
  it('belooft geen slot dat er niet is', async () => {
    expect((await put('buis', { title: 'Buis', protected: true, config: { src: 'https://youtu.be/aqz-KE-bpKQ' } })).status).toBe(400);
    const { STREAM: _stream, ...without } = env;
    const response = await worker.fetch(new Request(`${BASE}/api/media/x`, { method: 'PUT', headers: admin, body: JSON.stringify({ title: 'X', protected: true, config: { src: CF } }) }), without, { waitUntil: () => undefined });
    expect(response.status).toBe(501);
  });
});

describe('beheer in de browser', () => {
  const login = (password: string) => call('/api/login', { method: 'POST', headers: { Origin: BASE }, body: JSON.stringify({ password }) });
  const session = async () => (await login('geheim')).headers.get('Set-Cookie')!.split(';')[0]!;

  it('logt alleen in met het juiste wachtwoord en zet een afgeschermde cookie', async () => {
    expect((await login('fout')).status).toBe(401);
    const cookie = (await login('geheim')).headers.get('Set-Cookie');
    expect(cookie).toContain('HttpOnly; SameSite=Strict');
    expect(cookie).toContain('Secure');
    expect(cookie).not.toContain('geheim');
    expect((await call('/api/emails', { headers: { Cookie: await session() } })).status).toBe(200);
  });
  it('weigert een vervalste of verlopen sessie en een cookie vanaf een andere website', async () => {
    const cookie = await session();
    const [name, value] = cookie.split('=') as [string, string];
    const signature = value.split('.')[1]!;
    for (const forged of [`${name}=${Number(value.split('.')[0]) + 9999}.${signature}`, `${name}=1.${signature}`, `${name}=`]) {
      expect((await call('/api/emails', { headers: { Cookie: forged } })).status).toBe(401);
    }
    expect((await call('/api/emails', { headers: { Cookie: cookie, Origin: SITE } })).status).toBe(401);
  });
  it('stopt na te veel pogingen', async () => {
    const limited = { ...env, LOGIN_LIMITER: { limit: async () => ({ success: false }) } };
    const response = await worker.fetch(new Request(`${BASE}/api/login`, { method: 'POST', body: '{"password":"geheim"}' }), limited, { waitUntil: () => undefined });
    expect(response.status).toBe(429);
  });
  it('geeft de speler de gekozen stijl of anders de standaardstijl', async () => {
    const send = (path: string, body: unknown) => call(path, { method: 'PUT', headers: admin, body: JSON.stringify(body) });
    await send('/api/styles/rond', { name: 'Rond', config: { style: { radius: 30 } } });
    await send('/api/styles/strak', { name: 'Strak', config: { style: { radius: 0 } } });
    await send('/api/settings', { sites: ['nieuw.voorbeeld.nl/pagina'], defaultStyle: 'strak' });
    await put('stijl-a', { title: 'A', published: true, config: { src: CF, preset: 'rond' } });
    await put('stijl-b', { title: 'B', published: true, config: { src: CF } });
    const preset = async (id: string) => ((await (await call(`/api/player/${id}`)).json()) as { config: { preset: unknown } }).config.preset;
    expect(await preset('stijl-a')).toEqual({ style: { radius: 30 } });
    expect(await preset('stijl-b')).toEqual({ style: { radius: 0 } });
    expect(await (await call('/embed/stijl-a')).text()).toContain('"radius":30');
    const removed = await call('/api/styles/rond', { method: 'DELETE', headers: admin });
    expect(removed.status).toBe(409);
    expect(await removed.text()).toContain('A');
    const allowed = await call('/api/player/stijl-a', { headers: { Origin: 'https://nieuw.voorbeeld.nl' } });
    expect(allowed.headers.get('Access-Control-Allow-Origin')).toBe('https://nieuw.voorbeeld.nl');
    expect((await call('/api/player/stijl-a', { headers: { Origin: 'https://vreemd.nl' } })).headers.get('Access-Control-Allow-Origin')).toBeNull();
  });
  it('bewaart een afbeelding en levert precies hetzelfde bestand terug', async () => {
    const data = new Uint8Array([137, 80, 78, 71, 0, 255]);
    const send = (type: string, body: Uint8Array<ArrayBuffer>, headers = {}) => call('/api/files', { method: 'POST', headers: { ...headers, 'Content-Type': type }, body });
    expect((await send('image/png', data)).status).toBe(401);
    expect((await send('text/html', data, admin)).status).toBe(415);
    expect((await send('image/png', new Uint8Array(1_000_001), admin)).status).toBe(413);
    const { url } = (await (await send('image/png', data, admin)).json()) as { url: string };
    const file = await call(url.replace(BASE, ''));
    expect(new Uint8Array(await file.arrayBuffer())).toEqual(data);
    expect(file.headers.get('Content-Security-Policy')).toContain('sandbox');
  });
  it('verwijdert een e-mailadres bij alle video\'s', async () => {
    for (const videoId of ['les', 'open']) await call('/api/emails', { method: 'POST', body: JSON.stringify({ email: 'weg@voorbeeld.nl', videoId }) });
    await call('/api/emails', { method: 'DELETE', headers: admin, body: '{"email":"weg@voorbeeld.nl"}' });
    expect(await (await call('/api/emails', { headers: admin })).text()).not.toContain('weg@voorbeeld.nl');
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
