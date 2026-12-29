// @vitest-environment node
import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { getPlatformProxy } from 'wrangler';
import { signStreamToken } from '../../server/stream-token';
import type { Env } from '../../server/types';
import { createWorker } from '../../server/worker';

const BASE = 'https://video.example.com';
const SITE = 'https://site.example.com';
const CF = 'b236bde30eb07b9d01318940e5fc3eda';
const admin = { Authorization: 'Bearer secret' };
const worker = createWorker({ authorize: (request) => request.headers.get('Cookie') === 'member=yes' });
const generateToken = vi.fn(async () => 'viewtoken');
const update = vi.fn(async (_changes: { requireSignedURLs: boolean }) => undefined);
const stream = { videos: { list: async () => [] }, createDirectUpload: async () => ({ id: 'new', uploadURL: 'https://upload.example.com' }) };
let platform: Awaited<ReturnType<typeof getPlatformProxy<Env>>>;
let env: Env;
const waiting: Array<Promise<unknown>> = [];

const call = (path: string, init: RequestInit = {}, target = worker) =>
  target.fetch(new Request(BASE + path, init), env, { waitUntil: (promise) => waiting.push(promise) });
const put = (id: string, body: unknown) => call(`/api/media/${id}`, { method: 'PUT', headers: admin, body: JSON.stringify(body) });
const view = (sessionId: string, watched: number, extra = {}) => call('/api/views', {
  method: 'POST', headers: { Origin: SITE },
  body: JSON.stringify({ sessionId, videoId: 'lesson', title: 'Lesson', duration: 100, secondsWatched: watched, percentReached: watched, buckets: '1'.repeat(watched).padEnd(100, '0'), ...extra }),
});

interface Opened { ticket: string; manifest: string; mark: string; secret: CryptoKey }
const newKeys = () => crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey']);
const encode = (bytes: ArrayBuffer) => Buffer.from(bytes).toString('base64url');
const post = (id: string, body: unknown, headers = {}, target = worker) => call(`/api/play/${id}`, { method: 'POST', headers, body: JSON.stringify(body) }, target);
const open = async (id: string, headers = {}, extra = {}, target = worker) => post(id, { key: encode(await crypto.subtle.exportKey('raw', (await newKeys()).publicKey)), ...extra }, headers, target);
/** Does what the player does: agree on a key and keep the ticket. */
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
  for (const statement of ['0001_start', '0002_admin', '0003_copy_lock', '0004_viewers_playlists_audio', '0005_webinar', '0006_sessions', '0007_mails', '0008_opt_in', '0009_platform'].flatMap((name) => readFileSync(`migrations/${name}.sql`, 'utf8').split(';')).filter((part) => part.trim())) await db.prepare(statement).run();
  env = {
    DB: db, ADMIN_TOKEN: 'secret', ALLOWED_ORIGINS: SITE,
    STREAM: { ...stream, video: () => ({ generateToken, update, captions: { generate: async (language) => ({ language, status: 'inprogress' }) } }) },
  };
});
afterAll(() => platform.dispose());

describe('admin', () => {
  it.each(['/api/stats', '/api/emails', '/api/emails.csv', '/api/media'])('%s is closed without a token', async (path) => {
    expect((await call(path)).status).toBe(401);
    expect((await call(path, { headers: { Authorization: 'Bearer wrong' } })).status).toBe(401);
    expect((await call(path, { headers: admin })).status).toBe(200);
  });
  it('stays closed when ADMIN_TOKEN is not set', async () => {
    const response = await worker.fetch(new Request(`${BASE}/api/stats`, { headers: { Authorization: 'Bearer ' } }), { ...env, ADMIN_TOKEN: '' }, { waitUntil: () => undefined });
    expect(response.status).toBe(401);
  });
  it('refuses an unusable video link', async () => {
    expect((await put('wrong', { title: 'Error', config: { src: 'javascript:alert(1)' } })).status).toBe(400);
  });
});

describe('analytics', () => {
  it('adds up viewers and keeps the last report per viewer', async () => {
    expect((await view('viewer-aa', 20)).status).toBe(204);
    await view('viewer-aa', 80);
    await view('viewer-aa', 50);
    await view('viewer-bb', 40);
    const [stats] = (await (await call('/api/stats?videoId=lesson', { headers: admin })).json()) as Array<Record<string, unknown>>;
    expect(stats).toMatchObject({ videoId: 'lesson', views: 2, secondsWatched: 120, averagePercent: 60 });
    const retention = stats!.retention as number[];
    expect([retention[0], retention[39], retention[40], retention[79], retention[80]]).toEqual([2, 2, 1, 1, 0]);
  });
  it('filters by date', async () => {
    expect(await (await call('/api/stats?to=2000-01-01', { headers: admin })).json()).toEqual([]);
  });
  it('tells apps and websites apart', async () => {
    const day = new Date().toISOString().slice(0, 10);
    const read = async (path: string) => (await call(path, { headers: admin })).json();
    const [web] = (await read('/api/stats?videoId=lesson')) as Array<{ views: number }>;
    await view('phone-aaaaaaaa', 40, { platform: 'ios' });
    await view('phone-bbbbbbbb', 60, { platform: 'android' });
    await view('phone-bbbbbbbb', 80, { platform: 'android' });
    await view('odd-aaaaaaaaaa', 10, { platform: 'toaster' });
    expect(await read('/api/stats?videoId=lesson&platform=ios')).toMatchObject([{ views: 1, averagePercent: 40 }]);
    expect(await read('/api/stats?videoId=lesson&platform=android')).toMatchObject([{ views: 1, averagePercent: 80 }]);
    expect(await read('/api/stats?videoId=lesson&platform=web')).toMatchObject([{ views: web!.views + 1 }]);
    expect(await read('/api/stats?videoId=lesson')).toMatchObject([{ views: web!.views + 3 }]);
    expect(await read('/api/stats/days?videoId=lesson')).toEqual([{ day, web: web!.views + 1, ios: 1, android: 1 }]);
    expect(await read('/api/stats/days?to=2000-01-01')).toEqual([]);
    expect((await call('/api/stats/days')).status).toBe(401);
    await env.DB.prepare("DELETE FROM views WHERE session_id LIKE 'phone-%' OR session_id LIKE 'odd-%'").run();
  });
  it('refuses nonsense and other websites', async () => {
    expect((await view('viewer-cc', 10, { buckets: 'x' })).status).toBe(400);
    expect((await view('viewer-cc', 10, { duration: -5 })).status).toBe(400);
    expect((await call('/api/views', { method: 'POST', headers: { Origin: 'https://stranger.example' }, body: '{}' })).status).toBe(403);
  });
});

describe('measurement on shareable pages', () => {
  const save = (tags: object) => call('/api/settings', { method: 'PUT', headers: admin, body: JSON.stringify({ sites: [], defaultStyle: null, tags }) });
  const page = async (path: string) => (await call(path)).text();

  it('checks the ids and asks for a privacy statement', async () => {
    const privacyUrl = 'https://school.example.com/privacy';
    for (const tags of [{ measurementId: "G-1');alert(1)", privacyUrl }, { pixelId: '12ab', privacyUrl }, { measurementId: 'G-TEST1234' }, { measurementId: 'G-TEST1234', privacyUrl: 'javascript:alert(1)' }]) {
      expect((await save(tags)).status).toBe(400);
    }
    expect(await (await save({ measurementId: ' g-test1234 ', privacyUrl })).json()).toMatchObject({ tags: { measurementId: 'G-TEST1234', pixelId: '', privacyUrl } });
  });
  it('only measures on the open page itself; an iframe tells the website around it', async () => {
    await put('measured', { title: 'Measured', published: true, config: { src: CF } });
    expect(await page('/v/measured')).toContain('await pageTags({"measurementId":"G-TEST1234"');
    const embedded = await page('/embed/measured');
    expect(embedded).toContain('[forwardToPage(), forwardToApp()]');
    expect(embedded).not.toContain('G-TEST1234');
    await save({});
    expect(await page('/v/measured')).not.toContain('await pageTags');
  });
});

describe('email addresses', () => {
  it('stores an address once and makes the CSV safe', async () => {
    for (const email of ['Viewer@Example.com', 'viewer@example.com', '=cmd@example.com']) {
      expect((await call('/api/emails', { method: 'POST', body: JSON.stringify({ email, videoId: 'lesson' }) })).status).toBe(200);
    }
    const csv = await (await call('/api/emails.csv', { headers: admin })).text();
    expect(csv.match(/viewer@example\.com/g)).toHaveLength(1);
    expect(csv).toContain(`"'=cmd@example.com"`);
  });
  it('refuses an invalid address', async () => {
    expect((await call('/api/emails', { method: 'POST', body: JSON.stringify({ email: 'no', videoId: 'lesson' }) })).status).toBe(400);
  });
  it('keeps the answer to the checkbox apart from a form without one', async () => {
    const sent = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(null));
    env.WEBHOOK_URL = 'https://hook.example.com';
    const give = (email: string, optIn?: unknown) => call('/api/emails', { method: 'POST', body: JSON.stringify({ email, videoId: 'optin', ...(optIn !== undefined && { optIn }) }) });
    await give('asked-yes@example.com', true);
    await give('asked-no@example.com', false);
    await give('not-asked@example.com');
    await give('not-asked@example.com', 'yes');
    // A later visit without the tick does not take an earlier yes back.
    await give('asked-yes@example.com', false);
    await Promise.all(waiting);
    delete env.WEBHOOK_URL;
    const answers = sent.mock.calls.map((item) => JSON.parse(String(item[1]!.body)) as { email: string; optIn: boolean | null }).map(({ email, optIn }) => [email, optIn]);
    expect(answers).toEqual([['asked-yes@example.com', true], ['asked-no@example.com', false], ['not-asked@example.com', null], ['not-asked@example.com', null], ['asked-yes@example.com', true]]);
    const csv = await (await call('/api/emails.csv', { headers: admin })).text();
    expect(csv.split('\r\n')[0]).toBe('email,name,video,date,session,time_zone,opt_in');
    expect(csv).toMatch(/"asked-yes@example\.com".*"yes"/);
    expect(csv).toMatch(/"asked-no@example\.com".*"no"/);
    expect(csv).toMatch(/"not-asked@example\.com".*""$/m);
    sent.mockRestore();
  });
});

describe('videos and access', () => {
  it('protects only Cloudflare videos', async () => {
    expect((await put('loom', { title: 'Loom', private: true, config: { src: 'https://youtu.be/aqz-KE-bpKQ' } })).status).toBe(400);
  });
  it('hides a draft and shows a published video', async () => {
    await put('open', { title: 'Open <lesson>', config: { src: CF, description: '</script><script>alert(1)</script>' } });
    expect((await call('/api/player/open')).status).toBe(404);
    expect((await call('/v/open')).status).toBe(404);
    await put('open', { title: 'Open <lesson>', published: true, config: { src: CF, description: '</script><script>alert(1)</script>' } });
    expect((await call('/api/player/open')).status).toBe(200);
    const page = await (await call('/v/open')).text();
    expect(page).toContain('<h1>Open &lt;lesson&gt;</h1>');
    expect(page).not.toContain('<script>alert(1)');
    expect(page).toContain('"@type":"VideoObject"');
  });
  it('lets only members open a members-only video', async () => {
    await put('members', { title: 'Members', published: true, private: true, config: { src: CF } });
    for (const path of ['/v/members', '/api/player/members']) expect((await call(path)).status).toBe(403);
    expect(update).toHaveBeenLastCalledWith({ requireSignedURLs: true });
    expect((await open('members')).status).toBe(403);
    expect((await open('members', { Cookie: 'member=yes' }, {}, createWorker())).status).toBe(403);
    expect((await open('members', { Cookie: 'member=yes' })).status).toBe(200);
    expect(await (await call('/v/members', { headers: { Cookie: 'member=yes' } })).text()).toContain('noindex');
  });
  it('starts automatic captions', async () => {
    const response = await call('/api/captions/open', { method: 'POST', headers: admin, body: '{"language":"en"}' });
    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({ language: 'en', status: 'inprogress' });
  });
});

describe('copy lock', () => {
  const master = '#EXTM3U\n#EXT-X-MEDIA:TYPE=AUDIO,URI="stream_audio.m3u8"\nstream_video.m3u8\n';
  const read = async (opened: Opened, part: string, extra = {}) => {
    const response = await call('/api/part', { method: 'POST', body: JSON.stringify({ ticket: opened.ticket, part: part.split('/').pop(), ...extra }) });
    return { status: response.status, data: new Uint8Array(await response.arrayBuffer()) };
  };
  afterEach(() => { vi.restoreAllMocks(); });

  it('never reveals a video link', async () => {
    await put('locked', { title: 'Ending', published: true, protected: true, config: { src: CF } });
    const config = await (await call('/api/player/locked')).text();
    const page = await (await call('/v/locked')).text();
    for (const text of [config, page]) {
      expect(text).toContain('/api/play/locked');
      expect(text).not.toContain(CF);
      expect(text).not.toContain('cloudflarestream');
    }
    expect((await call('/api/token/locked', { method: 'POST', headers: admin })).status).toBe(404);
    expect((await call('/embed/locked')).headers.get('Content-Security-Policy')).toContain(`frame-ancestors 'self' ${SITE}`);
  });
  it('delivers pieces only encrypted and without readable addresses', async () => {
    const upstream = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(master));
    const opened = await openPlay('locked');
    expect(JSON.stringify(opened)).not.toMatch(/viewtoken|cloudflare/);
    const { status, data } = await read(opened, opened.manifest);
    expect(status).toBe(200);
    expect(String(upstream.mock.calls[0]![0])).toContain('/viewtoken/manifest/video.m3u8');
    expect(new TextDecoder().decode(data)).not.toContain('EXTM3U');
    const playlist = new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.slice(0, 12) }, opened.secret, data.slice(12)));
    expect(playlist).toContain('#EXTM3U');
    expect(playlist).not.toContain('stream_');
    expect(playlist.match(/https:\/\/part\.invalid\//g)).toHaveLength(2);
    await read(opened, playlist.trim().split('\n').at(-1)!, { range: 'bytes=0-99' });
    expect(String(upstream.mock.calls[1]![0])).toMatch(/viewtoken\/manifest\/stream_video\.m3u8$/);
    expect(upstream.mock.calls[1]![1]).toEqual({ headers: { Range: 'bytes=0-99' } });
  });
  it("refuses expired tickets, other people's pieces and homemade references", async () => {
    const upstream = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(master));
    await put('other', { title: 'Other', published: true, protected: true, config: { src: CF } });
    const [locked, other] = [await openPlay('locked'), await openPlay('other')];
    expect((await read(locked, other.manifest)).status).toBe(403);
    expect((await read(locked, 'homemade')).status).toBe(403);
    expect((await read({ ...locked, ticket: 'homemade' }, locked.manifest)).status).toBe(403);
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 11 * 60_000);
    expect((await read(locked, locked.manifest)).status).toBe(403);
    expect(upstream).not.toHaveBeenCalled();
  });
  it('keeps the same viewer code when renewing and finds the viewer', async () => {
    const members = createWorker({ authorize: () => ({ viewer: 'member@example.com' }) });
    const first = await openPlay('members', {}, {}, members);
    const second = await openPlay('members', {}, { ticket: first.ticket }, members);
    expect(first.mark).toMatch(/^member@example\.com [A-Z2-9]{6}$/);
    expect(second.mark).toBe(first.mark);
    expect((await openPlay('members', {}, {}, members)).mark).not.toBe(first.mark);
    const code = first.mark.split(' ')[1]!;
    expect((await call(`/api/plays/${code}`)).status).toBe(401);
    expect(await (await call(`/api/plays/${code.toLowerCase()}`, { headers: admin })).json()).toMatchObject({ viewer: 'member@example.com', title: 'Members' });
  });
  it('slows down anyone who tries to drain the video in one go', async () => {
    const opened = await openPlay('locked');
    const busy = { ...env, PART_LIMITER: { limit: async () => ({ success: false }) } };
    const response = await worker.fetch(new Request(`${BASE}/api/part`, { method: 'POST', body: JSON.stringify({ ticket: opened.ticket, part: opened.manifest.split('/').pop() }) }), busy, { waitUntil: () => undefined });
    expect(response.status).toBe(503);
  });
  it('does not promise a lock that is not there', async () => {
    expect((await put('tube', { title: 'Tube', protected: true, config: { src: 'https://youtu.be/aqz-KE-bpKQ' } })).status).toBe(400);
    const { STREAM: _stream, ...without } = env;
    const response = await worker.fetch(new Request(`${BASE}/api/media/x`, { method: 'PUT', headers: admin, body: JSON.stringify({ title: 'X', protected: true, config: { src: CF } }) }), without, { waitUntil: () => undefined });
    expect(response.status).toBe(501);
  });
});

describe('admin in the browser', () => {
  const login = (password: string) => call('/api/login', { method: 'POST', headers: { Origin: BASE }, body: JSON.stringify({ password }) });
  const session = async () => (await login('secret')).headers.get('Set-Cookie')!.split(';')[0]!;

  it('signs in only with the right password and sets a protected cookie', async () => {
    expect((await login('wrong')).status).toBe(401);
    const cookie = (await login('secret')).headers.get('Set-Cookie');
    expect(cookie).toContain('HttpOnly; SameSite=Strict');
    expect(cookie).toContain('Secure');
    expect(cookie).not.toContain('secret');
    expect((await call('/api/emails', { headers: { Cookie: await session() } })).status).toBe(200);
  });
  it('refuses a forged or expired session and a cookie from another website', async () => {
    const cookie = await session();
    const [name, value] = cookie.split('=') as [string, string];
    const signature = value.split('.')[1]!;
    for (const forged of [`${name}=${Number(value.split('.')[0]) + 9999}.${signature}`, `${name}=1.${signature}`, `${name}=`]) {
      expect((await call('/api/emails', { headers: { Cookie: forged } })).status).toBe(401);
    }
    expect((await call('/api/emails', { headers: { Cookie: cookie, Origin: SITE } })).status).toBe(401);
  });
  it('accepts the address of an app, but no other odd address', async () => {
    const save = (site: string) => call('/api/settings', { method: 'PUT', headers: admin, body: JSON.stringify({ sites: [site], defaultStyle: null }) });
    for (const site of ['capacitor://localhost', 'ionic://localhost', 'https://localhost']) {
      expect(((await (await save(site)).json()) as { sites: string[] }).sites).toEqual([site]);
    }
    for (const site of ['capacitor://evil.example.com', 'javascript:alert(1)', 'file:///etc']) expect((await save(site)).status).toBe(400);
    await call('/api/settings', { method: 'PUT', headers: admin, body: '{"sites":[],"defaultStyle":null}' });
  });
  it('stops after too many attempts', async () => {
    const limited = { ...env, LOGIN_LIMITER: { limit: async () => ({ success: false }) } };
    const response = await worker.fetch(new Request(`${BASE}/api/login`, { method: 'POST', body: '{"password":"other"}' }), limited, { waitUntil: () => undefined });
    expect(response.status).toBe(429);
  });
  it('gives the player the chosen style or otherwise the default style', async () => {
    const send = (path: string, body: unknown) => call(path, { method: 'PUT', headers: admin, body: JSON.stringify(body) });
    await send('/api/styles/round', { name: 'Round', config: { style: { radius: 30 } } });
    await send('/api/styles/sharp', { name: 'Sharp', config: { style: { radius: 0 } } });
    await send('/api/settings', { sites: ['new.example.com/page'], defaultStyle: 'sharp' });
    await put('style-a', { title: 'A', published: true, config: { src: CF, preset: 'round' } });
    await put('style-b', { title: 'B', published: true, config: { src: CF } });
    const preset = async (id: string) => ((await (await call(`/api/player/${id}`)).json()) as { config: { preset: unknown } }).config.preset;
    expect(await preset('style-a')).toEqual({ style: { radius: 30 } });
    expect(await preset('style-b')).toEqual({ style: { radius: 0 } });
    expect(await (await call('/embed/style-a')).text()).toContain('"radius":30');
    const removed = await call('/api/styles/round', { method: 'DELETE', headers: admin });
    expect(removed.status).toBe(409);
    expect(await removed.text()).toContain('A');
    const allowed = await call('/api/player/style-a', { headers: { Origin: 'https://new.example.com' } });
    expect(allowed.headers.get('Access-Control-Allow-Origin')).toBe('https://new.example.com');
    expect((await call('/api/player/style-a', { headers: { Origin: 'https://stranger.example' } })).headers.get('Access-Control-Allow-Origin')).toBeNull();
  });
  it('stores an image and returns exactly the same file', async () => {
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
  it('deletes an email address from all videos', async () => {
    for (const videoId of ['lesson', 'open']) await call('/api/emails', { method: 'POST', body: JSON.stringify({ email: 'gone@example.com', videoId }) });
    await call('/api/viewers', { method: 'DELETE', headers: admin, body: '{"viewer":"gone@example.com"}' });
    expect(await (await call('/api/emails', { headers: admin })).text()).not.toContain('gone@example.com');
  });
});

describe('viewers', () => {
  const settings = (body: object) => call('/api/settings', { method: 'PUT', headers: admin, body: JSON.stringify({ sites: [], defaultStyle: null, ...body }) });
  const history = async (viewer: string) => (await (await call(`/api/viewers?viewer=${encodeURIComponent(viewer)}`, { headers: admin })).json()) as { videos: Array<Record<string, unknown>>; emails: unknown[] };
  const list = async () => (await (await call('/api/viewers', { headers: admin })).json()) as Array<Record<string, unknown>>;

  it('keeps nobody by name until you turn that on', async () => {
    await settings({ trackViewers: false });
    await view('viewer-dd', 30, { viewer: 'Anna@Example.com' });
    expect((await history('anna@example.com')).videos).toEqual([]);
    expect((await call('/api/viewers')).status).toBe(401);
  });
  it('shows per person which parts were seen and forgets them on request', async () => {
    await settings({ trackViewers: true });
    await view('viewer-ee', 30, { viewer: 'Anna@Example.com' });
    await view('viewer-ff', 20, { viewer: 'anna@example.com', buckets: `${'0'.repeat(80)}${'1'.repeat(20)}` });
    const { videos } = await history('anna@example.com');
    expect(videos).toMatchObject([{ videoId: 'lesson', views: 2, seconds: 50, buckets: `${'1'.repeat(30)}${'0'.repeat(50)}${'1'.repeat(20)}` }]);
    expect((await list()).find((item) => item.viewer === 'anna@example.com')).toMatchObject({ videos: 1, seconds: 50, email: false });
    const [before] = (await (await call('/api/stats?videoId=lesson', { headers: admin })).json()) as Array<{ views: number }>;
    await call('/api/viewers', { method: 'DELETE', headers: admin, body: '{"viewer":"anna@example.com"}' });
    expect((await list()).some((item) => item.viewer === 'anna@example.com')).toBe(false);
    const [after] = (await (await call('/api/stats?videoId=lesson', { headers: admin })).json()) as Array<{ views: number }>;
    expect(after!.views).toBe(before!.views);
  });
  it('believes your own website over the browser about who is watching', async () => {
    const members = createWorker({ authorize: () => ({ viewer: 'member@example.com' }) });
    const report = { sessionId: 'viewer-gg', videoId: 'members', duration: 100, secondsWatched: 10, percentReached: 10, buckets: '1'.repeat(10).padEnd(100, '0'), viewer: 'someone-else@example.com' };
    await call('/api/views', { method: 'POST', body: JSON.stringify(report) }, members);
    expect((await history('member@example.com')).videos).toHaveLength(1);
    expect((await history('someone-else@example.com')).videos).toHaveLength(0);
  });
});

describe('webhook', () => {
  afterEach(() => { vi.restoreAllMocks(); });
  it('reports each step once, signed', async () => {
    const sent = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('ok'));
    const hooked = { ...env, WEBHOOK_URL: 'https://hooks.example.com/in', WEBHOOK_SECRET: 'shared' };
    const pending: Array<Promise<unknown>> = [];
    const report = (watched: number) => worker.fetch(new Request(`${BASE}/api/views`, {
      method: 'POST', body: JSON.stringify({ sessionId: 'viewer-hh', videoId: 'lesson', title: 'Lesson', duration: 100, secondsWatched: watched, percentReached: watched, buckets: '1'.repeat(watched).padEnd(100, '0'), viewer: 'anna@example.com' }),
    }), hooked, { waitUntil: (promise) => pending.push(promise) });
    for (const watched of [3, 30, 40, 20, 100]) {
      await report(watched);
      await Promise.all(pending);
    }
    const bodies = sent.mock.calls.map(([, init]) => JSON.parse(String(init!.body)) as { type: string; percent: number; viewer: string });
    expect(bodies.map(({ type, percent }) => `${type} ${percent}`)).toEqual(['start 0', 'progress 25', 'progress 50', 'progress 75', 'complete 100']);
    expect(bodies[0]!.viewer).toBe('anna@example.com');
    const [url, init] = sent.mock.calls[0]!;
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode('shared'), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    const signature = Buffer.from((init!.headers as Record<string, string>)['X-Prestige-Signature']!, 'hex');
    expect(url).toBe('https://hooks.example.com/in');
    expect(await crypto.subtle.verify('HMAC', key, signature, new TextEncoder().encode(String(init!.body)))).toBe(true);
  });
});

describe('playlists', () => {
  const save = (id: string, body: object) => call(`/api/playlists/${id}`, { method: 'PUT', headers: admin, body: JSON.stringify(body) });
  it('shows visitors only the videos they may see, in order', async () => {
    await put('draft', { title: 'Draft', config: { src: CF } });
    await save('course', { title: 'Course <one>', published: true, config: { items: ['open', 'members', 'draft', 'removed', 'locked'], countdown: 8 } });
    const list = async (headers = {}) => (await (await call('/api/playlist/course', { headers })).json()) as { countdown: number; autoAdvance: boolean; items: Array<{ id: string }> };
    const visitor = await list();
    expect(visitor).toMatchObject({ countdown: 8, autoAdvance: true });
    expect(visitor.items.map((item) => item.id)).toEqual(['open', 'locked']);
    expect(JSON.stringify(visitor.items[1])).not.toContain(CF);
    expect((await list({ Cookie: 'member=yes' })).items.map((item) => item.id)).toEqual(['open', 'members', 'locked']);
    const page = await call('/list/course');
    expect(await page.text()).toContain('<h1>Course &lt;one&gt;</h1>');
    expect(page.headers.get('Content-Security-Policy')).toContain('frame-ancestors');
  });
  it('keeps a draft playlist and the list of playlists closed', async () => {
    await save('later', { title: 'Later', config: { items: ['open'] } });
    expect((await call('/api/playlist/later')).status).toBe(404);
    expect((await call('/list/later')).status).toBe(404);
    expect((await call('/api/playlists')).status).toBe(401);
    expect((await save('bad', { title: 'Bad', config: { items: 'open' } })).status).toBe(400);
  });
});

describe('locked audio', () => {
  const sounds = new Map<string, ArrayBuffer>();
  const mp3 = readFileSync('test/browser/tone.mp3');
  const upload = (body: BodyInit) => call('/api/audio?name=Tone.mp3', { method: 'POST', headers: { ...admin, 'Content-Type': 'audio/mpeg' }, body });
  beforeAll(() => {
    env.AUDIO = {
      put: async (key, value) => { sounds.set(key, value); },
      get: async (key, { range }) => (sounds.has(key) ? { arrayBuffer: async () => sounds.get(key)!.slice(range.offset, range.offset + range.length) } : null),
      delete: async (key) => { sounds.delete(key); },
    };
  });
  const read = async (opened: Opened, part: string) => {
    const response = await call('/api/part', { method: 'POST', body: JSON.stringify({ ticket: opened.ticket, part: part.split('/').pop() }) });
    const data = new Uint8Array(await response.arrayBuffer());
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.slice(0, 12) }, opened.secret, data.slice(12)));
  };

  it('accepts only an mp3 from an administrator', async () => {
    expect((await call('/api/audio', { method: 'POST', body: mp3 })).status).toBe(401);
    expect((await upload('this is not audio')).status).toBe(415);
  });
  it('hands out the sound only in encrypted pieces', async () => {
    const { url, seconds } = (await (await upload(mp3)).json()) as { url: string; seconds: number };
    expect(seconds).toBeCloseTo(24, 0);
    expect((await call(url.replace(BASE, ''))).status).toBe(401);
    expect(await (await put('podcast', { title: 'Podcast', published: true, config: { src: url } })).json()).toMatchObject({ protected: true });
    const config = await (await call('/api/player/podcast')).text();
    expect(config).toContain('"audio":true');
    expect(config).not.toContain(url);
    const opened = await openPlay('podcast');
    const manifest = new TextDecoder().decode(await read(opened, opened.manifest));
    const parts = manifest.split('\n').filter((line) => line.startsWith('https://part.invalid/'));
    expect(parts).toHaveLength(3);
    const pieces = await Promise.all(parts.map((part) => read(opened, part)));
    const joined = Buffer.concat(pieces);
    expect(mp3.includes(joined)).toBe(true);
    expect(joined.length).toBeGreaterThan(mp3.length * 0.98);
  });
  it('removes the file together with the last item that uses it', async () => {
    expect(sounds.size).toBe(1);
    await call('/api/media/podcast', { method: 'DELETE', headers: admin });
    expect(sounds.size).toBe(0);
  });
});

describe('search engines and language', () => {
  it('lists only what everyone may see', async () => {
    await put('rich', { title: 'Cats & dogs', published: true, config: { src: 'https://youtu.be/aqz-KE-bpKQ' } });
    const xml = await (await call('/sitemap.xml')).text();
    expect(xml).toContain('<video:title>Cats &amp; dogs</video:title>');
    expect(xml).toContain(`<video:player_loc>${BASE}/embed/rich</video:player_loc>`);
    expect(xml).toContain(`<loc>${BASE}/v/locked</loc>`);
    for (const hidden of ['draft', 'members']) expect(xml).not.toContain(`/v/${hidden}<`);
    expect(await (await call('/robots.txt')).text()).toContain(`Sitemap: ${BASE}/sitemap.xml`);
    expect(await (await call('/embed/rich')).text()).toContain('noindex, indexifembedded');
  });
  it('gives the player the chosen language', async () => {
    await call('/api/settings', { method: 'PUT', headers: admin, body: '{"sites":[],"defaultStyle":null,"language":"nl"}' });
    expect(await (await call('/v/rich')).text()).toContain('<html lang="nl">');
    expect(await (await call('/api/player/rich')).json()).toMatchObject({ config: { language: 'nl' } });
  });
});

describe('signStreamToken', () => {
  it('creates a token that matches the public key', async () => {
    const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
    const pair = await crypto.subtle.generateKey({ ...algorithm, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['sign', 'verify']);
    const jwk = btoa(JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey)));
    const token = await signStreamToken(CF, { id: 'key', jwk }, { countries: ['NL'] });
    const [header, payload, signature] = token.split('.') as [string, string, string];
    const valid = await crypto.subtle.verify(algorithm.name, pair.publicKey, Buffer.from(signature, 'base64url'), new TextEncoder().encode(`${header}.${payload}`));
    expect(valid).toBe(true);
    expect(JSON.parse(Buffer.from(payload, 'base64url').toString())).toMatchObject({ sub: CF, kid: 'key', accessRules: [{ action: 'allow', country: ['NL'] }, { action: 'block' }] });
  });
});

describe('webinar', () => {
  const later = new Date(Date.now() + 3_600_000).toISOString();
  const register = (videoId: string) => call('/api/emails', { method: 'POST', body: JSON.stringify({ email: 'Guest@example.com', name: '=Guest', videoId }) });

  it('keeps the name and passes a registration on with its start', async () => {
    await put('webinar', { title: 'Webinar', published: true, config: { src: CF, preset: 'webinar', options: { webinar: { startsAt: later } } } });
    const sent = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(null));
    env.WEBHOOK_URL = 'https://hook.example.com';
    expect((await register('webinar')).status).toBe(200);
    await Promise.all(waiting);
    delete env.WEBHOOK_URL;
    expect(JSON.parse(String(sent.mock.calls[0]![1]!.body))).toMatchObject({ type: 'registration', title: 'Webinar', email: 'guest@example.com', name: '=Guest', startsAt: later });
    expect(await (await call('/api/emails.csv', { headers: admin })).text()).toContain(`"guest@example.com","'=Guest","webinar"`);
    const viewers = (await (await call('/api/viewers', { headers: admin })).json()) as Array<{ viewer: string; name: string | null }>;
    expect(viewers.find((item) => item.viewer === 'guest@example.com')?.name).toBe('=Guest');
  });
  it('keeps the session someone chose, and moves them when they choose again', async () => {
    await put('choice', { title: 'Choice', published: true, protected: true, config: { src: CF, preset: 'webinar', options: { webinar: { schedule: 'choice', startsAt: later } } } });
    const choose = (startsAt: unknown, email = 'chooser@example.com') => call('/api/emails', { method: 'POST', body: JSON.stringify({ email, videoId: 'choice', startsAt }) });
    const [first, second] = [1, 2].map((hours) => new Date(Date.now() + hours * 3_600_000).toISOString()) as [string, string];
    await choose(first);
    await choose(second);
    await choose(second, 'other@example.com');
    await choose('=cmd', 'wrong@example.com');
    await choose('2999-01-01T00:00:00Z', 'far@example.com');
    expect((await call('/api/sessions')).status).toBe(401);
    const sessions = (await (await call('/api/sessions', { headers: admin })).json()) as Array<{ videoId: string }>;
    expect(sessions.filter((item) => item.videoId === 'choice')).toEqual([{ videoId: 'choice', title: 'Choice', startsAt: second, registered: 2 }]);
    expect(await (await call('/api/emails.csv', { headers: admin })).text()).toContain(`"${second}"`);
    expect((await open('choice')).status).toBe(200);
  });
  it('keeps a locked webinar closed until it starts, except for the administrator', async () => {
    const config = (startsAt: string) => ({ title: 'Locked webinar', published: true, protected: true, config: { src: CF, options: { webinar: { enabled: true, startsAt } } } });
    await put('locked-webinar', config(later));
    expect((await open('locked-webinar')).status).toBe(403);
    expect((await open('locked-webinar', admin)).status).toBe(200);
    await put('locked-webinar', config(new Date(Date.now() - 1000).toISOString()));
    expect((await open('locked-webinar')).status).toBe(200);
  });
});

describe('webinar emails', () => {
  type Message = Parameters<NonNullable<Env['EMAIL']>['send']>[0];
  const send = vi.fn(async (_message: Message): Promise<unknown> => ({ messageId: '1' }));
  const settings = (mail: object) => call('/api/settings', { method: 'PUT', headers: admin, body: JSON.stringify({ sites: ['https://school.example.com'], defaultStyle: null, mail }) });
  const register = (videoId: string, email: string, extra = {}) =>
    call('/api/emails', { method: 'POST', headers: { Origin: 'https://school.example.com' }, body: JSON.stringify({ videoId, email, name: 'Guest', timeZone: 'Asia/Tokyo', page: 'https://school.example.com/training?a=1#b', ...extra }) });
  const settle = async () => { await Promise.all(waiting.splice(0)); };
  const run = () => worker.scheduled(null, env, { waitUntil: () => undefined });
  const to = (address: string) => send.mock.calls.map(([message]) => message).filter((message) => message.to === address);
  const on = { enabled: true };
  const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();
  const save = (id: string, startsAt: string, mails: object, options = {}) =>
    put(id, { title: 'Build an agent', published: true, config: { src: CF, preset: 'webinar', mails, options: { webinar: { startsAt }, ...options } } });

  beforeAll(async () => {
    env = { ...env, EMAIL: { send } };
    await settings({ name: 'School', address: 'hello@school.example.com', replyTo: '' });
  });
  afterEach(() => { send.mockReset(); send.mockResolvedValue({ messageId: '1' }); });

  it('confirms once, in the time zone of the viewer, with a personal link that registers another device', async () => {
    await save('mail-confirm', '2030-01-10T10:00:00.000Z', { confirm: on }, { giveaway: { enabled: true, link: 'https://school.example.com/checklist.pdf', buttonText: 'Get the checklist' } });
    await register('mail-confirm', 'one@example.com');
    await register('mail-confirm', 'one@example.com');
    await settle();
    expect(to('one@example.com')).toHaveLength(1);
    const [message] = to('one@example.com');
    expect(message).toMatchObject({ from: { email: 'hello@school.example.com', name: 'School' }, subject: 'You are registered: Build an agent' });
    expect(message!.text).toContain('19:00');
    expect(message!.text).toContain('Tokyo (GMT+9)');
    expect(message!.text).toContain('Get the checklist: https://school.example.com/checklist.pdf');
    const [, seat] = message!.text.match(/https:\/\/school\.example\.com\/training\?pp-seat=(\w+)/)!;
    expect(await (await call(`/api/seat/${seat}`)).json()).toMatchObject({ videoId: 'mail-confirm', email: 'one@example.com', name: 'Guest' });
    expect((await call('/api/seat/wrong')).status).toBe(404);
  });

  it('never shows the texts of the emails to viewers', async () => {
    await save('mail-secret', inMinutes(600), { confirm: { enabled: true, text: 'Only for my guests' } });
    expect(await (await call('/api/player/mail-secret')).text()).not.toContain('Only for my guests');
    expect(await (await call('/v/mail-secret')).text()).not.toContain('Only for my guests');
    expect(await (await call('/api/media/mail-secret', { headers: admin })).text()).toContain('Only for my guests');
  });

  it('reminds in time, once, and only who did not just register', async () => {
    const mails = { confirm: on, remind: { enabled: true, minutes: 60 } };
    await save('mail-remind', inMinutes(180), mails);
    await register('mail-remind', 'early@example.com');
    await settle();
    await run();
    expect(to('early@example.com').map(({ subject }) => subject)).toEqual(['You are registered: Build an agent']);
    // The webinar moves forward: the new date counts, also for who registered before.
    await save('mail-remind', inMinutes(40), mails);
    await register('mail-remind', 'late@example.com');
    await settle();
    await run();
    await run();
    expect(to('early@example.com').map(({ subject }) => subject)).toEqual(['You are registered: Build an agent', 'Starts soon: Build an agent']);
    expect(to('late@example.com')).toHaveLength(1);
  });

  it('writes afterwards, but not to webinars of long ago', async () => {
    const mails = { follow: { enabled: true, hours: 2 } };
    await save('mail-follow', inMinutes(-130), mails);
    await save('mail-old', inMinutes(-60 * 24 * 9), mails);
    await register('mail-follow', 'guest@example.com');
    await register('mail-old', 'old@example.com');
    await settle();
    await run();
    expect(to('guest@example.com').map(({ subject }) => subject)).toEqual(['About Build an agent']);
    expect(to('old@example.com')).toHaveLength(0);
  });

  it('stops after someone unsubscribes, and only after confirming that', async () => {
    await save('mail-stop', inMinutes(40), { remind: on });
    await register('mail-stop', 'stop@example.com');
    const { seat } = (await env.DB.prepare('SELECT seat FROM emails WHERE email = ?1').bind('stop@example.com').first<{ seat: string }>())!;
    expect(await (await call(`/stop/${seat}`)).text()).toContain('<form method="post">');
    expect((await env.DB.prepare('SELECT mail_off FROM emails WHERE seat = ?1').bind(seat).first<{ mail_off: number }>())!.mail_off).toBe(0);
    expect((await call(`/stop/${seat}`, { method: 'POST', body: 'List-Unsubscribe=One-Click' })).status).toBe(200);
    await run();
    expect(to('stop@example.com')).toHaveLength(0);
  });

  it('tries again after a passing fault and gives up on a refused address', async () => {
    await save('mail-retry', inMinutes(600), { confirm: on });
    send.mockImplementation(async ({ to: address }) => { throw Object.assign(new Error('no'), { code: address.startsWith('gone') ? 'E_RECIPIENT_SUPPRESSED' : 'E_RATE_LIMIT_EXCEEDED' }); });
    await register('mail-retry', 'busy@example.com');
    await register('mail-retry', 'gone@example.com');
    await settle();
    await run();
    expect(send, 'not right away').toHaveBeenCalledTimes(2);
    await env.DB.prepare("UPDATE mails SET retry_at = '2020-01-01T00:00:00.000Z' WHERE status = 'retry'").run();
    send.mockReset();
    await run();
    expect(send.mock.calls.map(([message]) => message.to)).toEqual(['busy@example.com']);
    expect(await (await call('/api/mails/mail-retry', { headers: admin })).json()).toEqual(expect.arrayContaining([
      { kind: 'confirm', status: 'sent', error: null, count: 1 }, { kind: 'confirm', status: 'failed', error: 'E_RECIPIENT_SUPPRESSED', count: 1 },
    ]));
  });

  it('cannot be used to flood a mailbox or to send someone a link of your own', async () => {
    for (let index = 0; index < 13; index += 1) {
      await save(`mail-flood-${index}`, inMinutes(600), { confirm: on });
      await register(`mail-flood-${index}`, 'victim@example.com', { name: 'Win at https://evil.com {link}', page: 'https://evil.com/' });
      await settle();
    }
    expect(to('victim@example.com')).toHaveLength(10);
    const { text, html } = to('victim@example.com')[0]!;
    expect(text + html).not.toMatch(/evil\.com/);
    expect(text).toContain(`${BASE}/v/mail-flood-0?pp-seat=`);
  });

  it('sends nothing for a draft, without a sender or without a connection', async () => {
    await put('mail-draft', { title: 'Draft', published: false, config: { src: CF, preset: 'webinar', mails: { confirm: on } } });
    await register('mail-draft', 'none@example.com');
    await save('mail-none', inMinutes(40), { confirm: on, remind: on });
    await settings({ name: '', address: '' });
    await register('mail-none', 'none@example.com');
    await settle();
    await run();
    expect(send).not.toHaveBeenCalled();
    expect((await call('/api/mails/mail-none', { method: 'POST', headers: admin, body: '{"kind":"confirm","to":"me@example.com"}' })).status).toBe(409);
    expect((await settings({ name: 'x', address: 'no address' })).status).toBe(400);
    await settings({ name: 'School\r\nBcc: x@example.com', address: 'hello@school.example.com' });
    expect((await call('/api/mails/mail-none', { method: 'POST', headers: admin, body: '{"kind":"confirm","to":"me@example.com"}' })).status).toBe(200);
    expect(to('me@example.com')[0]!.from.name).not.toMatch(/[\r\n]/);
    expect((await call('/api/mails/mail-none', { method: 'POST', body: '{"kind":"confirm","to":"me@example.com"}' })).status).toBe(401);
  });

  it('forgets the emails of a person too', async () => {
    await call('/api/viewers', { method: 'DELETE', headers: admin, body: '{"viewer":"one@example.com"}' });
    expect((await env.DB.prepare('SELECT COUNT(*) AS count FROM mails WHERE email = ?1').bind('one@example.com').first<{ count: number }>())!.count).toBe(0);
  });

  it('keeps a pdf as a giveaway and offers it as a download', async () => {
    const response = await call('/api/files?name=My%20checklist.pdf', { method: 'POST', headers: { ...admin, 'Content-Type': 'application/pdf' }, body: '%PDF-1.7' });
    const { url } = (await response.json()) as { url: string };
    expect(url).toMatch(/\/files\/\w+\/My%20checklist\.pdf$/);
    expect((await call(new URL(url).pathname)).headers.get('Content-Disposition')).toBe('attachment; filename="My checklist.pdf"');
  });
});

describe('most watched parts', () => {
  const player = async (id: string) => ((await (await call(`/api/player/${id}`)).json()) as { config: { popularity?: number[]; thumbnails?: string } }).config;
  const fill = async (videoId: string, count: number) => {
    for (let index = 0; index < count; index += 1) await view(`${videoId}-viewer-${index}`, index % 2 ? 80 : 40, { videoId });
  };
  const src = `https://customer-abc.cloudflarestream.com/${CF}/manifest/video.m3u8`;

  it('sends the counts of enough real views, and only when the graph is on', async () => {
    const options = { behavior: { mostWatched: true } };
    await put('graph-on', { title: 'On', published: true, config: { src, options } });
    await put('graph-off', { title: 'Off', published: true, config: { src } });
    await put('graph-few', { title: 'Few', published: true, config: { src, options } });
    await Promise.all([fill('graph-on', 20), fill('graph-off', 20), fill('graph-few', 19)]);
    const { popularity } = await player('graph-on');
    expect(popularity).toHaveLength(100);
    expect([popularity![0], popularity![39], popularity![40], popularity![79], popularity![80]]).toEqual([20, 20, 10, 10, 0]);
    expect((await player('graph-off')).popularity).toBeUndefined();
    expect((await player('graph-few')).popularity).toBeUndefined();
  });
  it('gives out no loose pictures of a video with a copy lock', async () => {
    const thumbnails = 'https://site.example.com/thumbs.vtt';
    await put('open-pictures', { title: 'Open', published: true, config: { src, thumbnails } });
    await put('locked-pictures', { title: 'Locked', published: true, protected: true, config: { src, thumbnails } });
    expect((await player('open-pictures')).thumbnails).toBe(thumbnails);
    const locked = await player('locked-pictures');
    expect(JSON.stringify(locked)).not.toContain('thumbs.vtt');
  });
});
