// Draait de Worker lokaal en speelt een video af via de instant pagina en via gewone HTML zonder React.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const base = 'http://localhost:8799';
const state = mkdtempSync(join(tmpdir(), 'prestige-'));
const admin = { Authorization: 'Bearer lokaal', 'Content-Type': 'application/json' };
const wrangler = 'node_modules/.bin/wrangler';
execFileSync(wrangler, ['d1', 'migrations', 'apply', 'prestige-player', '--local', '--persist-to', state], { stdio: 'pipe', env: { ...process.env, CI: '1' } });
const server = spawn(wrangler, ['dev', '--port', '8799', '--persist-to', state, '--var', 'ADMIN_TOKEN:lokaal'], { stdio: ['ignore', 'pipe', 'pipe'] });
let output = '';
for (const stream of [server.stdout, server.stderr]) stream.on('data', (chunk) => { output += chunk; });
const browser = await chromium.launch();
let failed = false;

try {
  for (let attempt = 0; ; attempt += 1) {
    const ready = await fetch(`${base}/api/media`, { headers: admin }).then((response) => response.ok, () => false);
    if (ready) break;
    assert.ok(attempt < 60, 'Worker start niet');
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  const config = {
    src: 'https://customer-m033z5x00ks6nunl.cloudflarestream.com/b236bde30eb07b9d01318940e5fc3eda/manifest/video.m3u8',
    description: 'Een korte voorbeeldvideo.', preset: { emailCapture: { enabled: true, at: 5 } },
  };
  const saved = await fetch(`${base}/api/media/welkom`, { method: 'PUT', headers: admin, body: JSON.stringify({ title: 'Welkom', published: true, config }) });
  assert.equal(saved.status, 200);

  const page = await browser.newPage({ viewport: { width: 1200, height: 860 } });
  await page.goto(`${base}/v/welkom`);
  await page.locator('.pp-start').click();
  await page.getByRole('textbox', { name: 'E-mailadres' }).fill('kijker@voorbeeld.nl');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('video')?.currentTime > 5, null, { timeout: 20000 });
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/instant-pagina.png` });
  await page.goto('about:blank');
  await new Promise((resolve) => setTimeout(resolve, 1000));
  const read = async (path) => (await fetch(base + path, { headers: admin })).json();
  const [stats] = await read('/api/stats');
  assert.equal(stats.videoId, 'welkom');
  assert.ok(stats.secondsWatched >= 4, 'kijktijd komt binnen bij verlaten van de pagina');
  assert.equal((await read('/api/emails'))[0].email, 'kijker@voorbeeld.nl');
  console.log('goed   instant pagina, e-mail en kijkcijfers');

  await page.route(`${base}/los.html`, (route) => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><script type="module" src="/prestige-player.js"></script>
      <prestige-player src="${config.src}" title="Zonder React" preset="course"></prestige-player><a href="#" data-prestige-seek="0:10">0:10</a>`,
  }));
  await page.goto(`${base}/los.html`);
  await page.getByRole('link', { name: '0:10' }).click();
  await page.waitForFunction(() => document.querySelector('video')?.currentTime > 10, null, { timeout: 20000 });
  await page.evaluate(() => document.querySelector('prestige-player').remove());
  assert.equal(await page.locator('video').count(), 0);
  console.log('goed   gewone HTML zonder React');

  const extra = { preset: { behavior: { savePosition: true, focusMode: true } }, overlays: [{ id: 'a', text: 'Actie: vandaag gratis', from: 0, to: 60 }] };
  await page.route(`${base}/voorproef.html`, (route) => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><script type="module" src="/prestige-player.js"></script>
      <prestige-player src="${config.src}" muted-preview config='${JSON.stringify(extra)}'></prestige-player><div style="height:3000px"></div>`,
  }));
  const playing = (minimum) => page.waitForFunction((time) => document.querySelector('video')?.currentTime > time, minimum, { timeout: 20000 });
  await page.goto(`${base}/voorproef.html`);
  await playing(1);
  assert.equal(await page.evaluate(() => document.querySelector('video').muted), true);
  await page.getByText('Klik voor geluid').waitFor();
  await page.locator('.pp-surface').click();
  await page.waitForFunction(() => { const video = document.querySelector('video'); return !video.muted && !video.paused; });
  await page.getByText('Actie: vandaag gratis').waitFor();
  await playing(5);
  await page.mouse.wheel(0, 2500);
  await page.waitForFunction(() => document.querySelector('video').paused, null, { timeout: 5000 });
  await page.reload();
  await playing(0.5);
  await page.locator('.pp-surface').click();
  await playing(4.5);
  console.log('goed   gedempt voorproefje, tijdlaag, focusstand en verder kijken');
} catch (error) {
  failed = true;
  console.log(`FOUT   ${error.message}\n${output.slice(-1500)}`);
}
await browser.close();
server.kill('SIGTERM');
rmSync(state, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
