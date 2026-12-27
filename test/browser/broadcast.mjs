// Sends a real live stream with ffmpeg and follows one viewer: waiting, picture, a drop, picture again, the end.
// Needs ffmpeg and the standalone build (npm run build).
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = 8811;
const base = `http://127.0.0.1:${PORT}`;
const shots = process.env.SHOTS;
const streams = mkdtempSync(join(tmpdir(), 'prestige-live-'));
const TYPES = { '.js': 'text/javascript', '.m3u8': 'application/vnd.apple.mpegurl', '.ts': 'video/mp2t' };
let status = { state: 'waiting' };
const questions = [];

const page = (width) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Broadcast</title><body style="margin:0;padding:16px;background:#f4f4f4;font-family:sans-serif"><div id="player" style="max-width:${width}px"></div>
<script type="module">
import { mount } from '/prestige-player.js';
window.events = [];
mount('#player', { title: 'Question evening', videoId: 'evening', onEvent: (event) => window.events.push(event), options: { broadcast: {
  enabled: true, statusUrl: '/status', pollSeconds: 3, startsAt: new Date(Date.now() + 3600000).toISOString(),
  questions: true, questionsUrl: '/questions', replayLink: '/recording' } } });
</script></body></html>`;

const server = createServer((request, response) => {
  const { pathname, searchParams } = new URL(request.url, base);
  if (pathname === '/') return response.writeHead(200, { 'Content-Type': 'text/html' }).end(page(searchParams.get('width') ?? '900'));
  if (pathname === '/status') return response.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(status));
  if (pathname === '/questions' && request.method === 'POST') {
    let body = '';
    request.on('data', (part) => { body += part; });
    request.on('end', () => { questions.push(JSON.parse(body)); response.writeHead(200, { 'Content-Type': 'application/json' }).end('{"ok":true}'); });
    return undefined;
  }
  const file = pathname.startsWith('/live/') ? join(streams, normalize(pathname.slice(6))) : join('dist/standalone', normalize(pathname));
  if (!file.startsWith(streams) && !file.startsWith('dist/standalone')) return response.writeHead(403).end();
  if (!existsSync(file)) return response.writeHead(404).end();
  response.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
  return createReadStream(file).pipe(response);
});
await new Promise((resolve) => server.listen(PORT, '127.0.0.1', resolve));

/** Starts a broadcast in its own folder, as each one gets its own video at a video service. */
async function goOnAir(name) {
  mkdirSync(join(streams, name));
  const playlist = join(streams, name, 'live.m3u8');
  const encoder = spawn('ffmpeg', ['-loglevel', 'error', '-re', '-f', 'lavfi', '-i', 'testsrc=size=640x360:rate=25', '-f', 'lavfi', '-i', 'sine=frequency=440',
    '-c:v', 'libx264', '-preset', 'ultrafast', '-tune', 'zerolatency', '-pix_fmt', 'yuv420p', '-g', '25', '-c:a', 'aac', '-f', 'hls', '-hls_time', '1', '-hls_list_size', '6',
    '-hls_flags', 'delete_segments+omit_endlist', playlist], { stdio: ['ignore', 'ignore', 'inherit'] });
  const until = Date.now() + 15000;
  while (!existsSync(playlist)) {
    assert.ok(Date.now() < until, 'ffmpeg did not start a stream');
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  status = { state: 'live', src: `/live/${name}/live.m3u8` };
  return () => encoder.kill('SIGKILL');
}

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
let stop = () => undefined;
let failed = false;
try {
  const context = await browser.newContext({ viewport: { width: 1100, height: 900 }, locale: 'en', deviceScaleFactor: Number(process.env.SCALE ?? 1) });
  const tab = await context.newPage();
  const errors = [];
  tab.on('pageerror', (error) => errors.push(error.message));
  const shot = async (name) => { if (shots) await tab.screenshot({ path: `${shots}/broadcast-${name}.png`, fullPage: true }); };
  const playing = (after = 0) => tab.waitForFunction((least) => {
    const video = document.querySelector('.pp video');
    return video && !video.paused && video.currentTime > least && video.videoWidth > 0;
  }, after, { timeout: 30000 });
  const player = tab.locator('.pp');

  await tab.goto(base);
  await player.getByText('The broadcast starts soon').waitFor();
  await player.getByRole('timer').waitFor();
  assert.equal(await tab.locator('video').count(), 0, 'nothing loads before the broadcast');
  await player.getByLabel('Your question').fill('Does this also work with Outlook?');
  await shot('waiting');
  console.log('ok     waiting screen with countdown and question form');

  stop = await goOnAir('first');
  await playing(1);
  await player.getByText('Live', { exact: true }).waitFor();
  assert.equal(await player.getByRole('slider', { name: 'Position in the video' }).count(), 0, 'a live picture has no seek bar');
  assert.equal(await player.getByLabel('Your question').inputValue(), 'Does this also work with Outlook?', 'the question survives the start');
  await player.hover();
  await shot('live');
  await player.getByLabel('Name').fill('Sam');
  await player.getByRole('button', { name: 'Send question' }).click();
  await player.getByText('Your question was sent.').waitFor();
  assert.equal(questions.length, 1);
  assert.deepEqual({ ...questions[0], page: null }, { question: 'Does this also work with Outlook?', name: 'Sam', videoId: 'evening', page: null });
  console.log('ok     picture starts by itself, question arrives');

  stop();
  status = { state: 'waiting' };
  await player.getByText('The picture has stopped.', { exact: false }).waitFor({ timeout: 15000 });
  assert.equal(await tab.locator('video').count(), 0);
  await shot('paused');
  stop = await goOnAir('second');
  await playing(1);
  console.log('ok     picture comes back after a drop, as a new stream');

  // The encoder dies while the status still says live: the player has to get through that without the viewer.
  const before = await tab.evaluate(() => document.querySelector('.pp video').currentTime);
  stop();
  await tab.waitForTimeout(4000);
  assert.equal(await player.getByRole('alert').count(), 0, 'no error screen during a drop');
  stop = await goOnAir('third');
  await playing(0.5);
  assert.ok(before > 0);
  console.log('ok     a new stream replaces a dead one without an error screen');

  status = { state: 'over' };
  await player.getByText('The broadcast is over').waitFor({ timeout: 15000 });
  assert.equal(await player.getByRole('link', { name: 'Watch the recording' }).getAttribute('href'), '/recording');
  assert.equal(await player.getByLabel('Your question').count(), 0, 'no questions after the end');
  await shot('over');
  const events = await tab.evaluate(() => window.events);
  assert.ok(events.some((event) => event.type === 'question'));
  assert.ok(events.every((event) => !JSON.stringify(event).includes('Outlook')), 'the question itself is in no event');
  assert.ok(events.every((event) => event.type !== 'milestone' && event.percent === 0 && Number.isFinite(event.duration)), 'no percentages of a stream without length');
  assert.deepEqual(errors, []);
  console.log('ok     end screen, and events without question text or invented percentages');

  const phone = await browser.newContext({ ...createRequire(import.meta.url)('playwright').devices['iPhone 13'], locale: 'en' });
  const small = await phone.newPage();
  status = { state: 'waiting' };
  await small.goto(`${base}/?width=390`);
  await small.getByText('The broadcast starts soon').waitFor();
  const fits = await small.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  assert.ok(fits, 'fits a phone without sideways scrolling');
  const button = await small.getByRole('button', { name: 'Send question' }).boundingBox();
  assert.ok(button.height >= 44, 'the button is large enough for a thumb');
  if (shots) await small.screenshot({ path: `${shots}/broadcast-phone.png`, fullPage: true });
  console.log('ok     fits a phone');
} catch (error) {
  failed = true;
  console.error(error);
} finally {
  stop();
  await browser.close();
  server.close();
  rmSync(streams, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
