// Measurement with Google Analytics, Tag Manager and the Meta Pixel. Google and Meta are replaced by an empty script:
// this checks what the pages load and hand over, not what those services do with it.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { startWorker, VIDEO } from './start-worker.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const { base, stop, log } = await startWorker(8797);
const admin = { Authorization: 'Bearer local', 'Content-Type': 'application/json' };
const browser = await chromium.launch();
const site = 'http://localhost:5198';
let failed = false;

const website = createServer((_, response) => response.setHeader('Content-Type', 'text/html').end(`<!doctype html><html lang="nl">
  <script>window.dataLayer = []; function gtag() { dataLayer.push(arguments); }</script>
  <script type="module">import { measureFrames, googleAnalytics } from '${base}/prestige-player.js'; measureFrames('${base}', [googleAnalytics()]);</script>
  <prestige-player media="course" server="${base}" analytics="google-tag-manager"></prestige-player>
  <iframe src="${base}/embed/second" width="800" height="450" allow="autoplay"></iframe>`)).listen(5198);

/** A new visitor. Remembers which outside tags the pages ask for. */
async function visit(options = {}) {
  const context = await browser.newContext({ viewport: { width: 1200, height: 860 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1, ...options });
  const asked = [];
  for (const host of ['www.googletagmanager.com', 'connect.facebook.net']) {
    await context.route(`https://${host}/**`, (route) => { asked.push(host); return route.fulfill({ contentType: 'text/javascript', body: '' }); });
  }
  const page = await context.newPage();
  const shot = async (name) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
  /** Everything handed to Google and Meta, as plain lists. */
  const sent = () => page.evaluate(() => ({ google: (window.dataLayer ?? []).map((item) => (item.event ? item : Array.from(item))), meta: window.fbq?.queue ?? [] }));
  return { context, page, asked, shot, sent };
}
const names = ({ google }) => google.filter((item) => item[0] === 'event').map((item) => item[1]);
const put = async (path, body) => assert.equal((await fetch(base + path, { method: 'PUT', headers: admin, body: JSON.stringify(body) })).status, 200, path);

const checks = {
  async 'the shareable page asks first and sends nothing personal'() {
    for (const [size, options] of [['wide', {}], ['phone', { viewport: { width: 390, height: 844 } }]]) {
      const { context, page, asked, shot, sent } = await visit(options);
      await page.goto(`${base}/v/course?email=viewer@example.com&utm_source=mail`);
      await page.locator('.measure-ask h2').waitFor();
      await page.waitForLoadState('networkidle');
      await shot(`measure-ask-${size}`);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'page fits');
      await page.locator('.pp-start').click();
      await page.waitForFunction(() => document.querySelector('video')?.currentTime > 1, null, { timeout: 20000 });
      assert.deepEqual(asked, [], 'nothing loads before the answer');
      assert.equal(await page.evaluate(() => 'gtag' in window || 'fbq' in window || document.cookie !== ''), false);

      await page.locator('.measure-ask').getByRole('button').last().click();
      await page.waitForFunction(() => window.dataLayer?.some((item) => item[1] === 'video_progress'), null, { timeout: 30000 });
      await page.getByRole('textbox', { name: 'Email address' }).fill('viewer@example.com', { timeout: 20000 });
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => window.fbq?.queue.some((item) => item[2] === 'Lead' || item[1] === 'Lead'), null, { timeout: 10000 });
      const all = await sent();
      assert.deepEqual([...new Set(asked)].sort(), ['connect.facebook.net', 'www.googletagmanager.com']);
      assert.deepEqual(names(all).slice(0, 2), ['video_start', 'video_progress']);
      assert.equal(names(all).filter((name) => name === 'video_start').length, 1);
      assert.ok(names(all).includes('generate_lead'));
      assert.ok(all.google.find((item) => item[0] === 'config')[2].page_location.endsWith('/v/course?utm_source=mail'));
      assert.ok(!JSON.stringify(all).includes('viewer@example.com'), 'no email address goes out');
      await context.close();
    }
  },

  async 'no stays no, and the choice can be changed'() {
    const { context, page, asked } = await visit();
    await page.goto(`${base}/v/course`);
    await page.locator('.measure-ask').getByRole('button').first().click();
    await page.reload();
    await page.locator('.measure-again').waitFor();
    assert.equal(await page.locator('.measure-ask').isVisible(), false, 'does not ask again');
    assert.deepEqual(asked, []);
    await page.locator('.measure-again').click();
    await page.locator('.measure-ask').getByRole('button').nth(1).click();
    await page.waitForFunction(() => 'gtag' in window);
    assert.equal(await page.evaluate(() => 'fbq' in window), false, 'only statistics');
    await page.evaluate(() => { document.cookie = '_ga=GA1.1.1; Path=/'; });
    await page.locator('.measure-again').click();
    await Promise.all([page.waitForEvent('load'), page.locator('.measure-ask').getByRole('button').first().click()]);
    await page.locator('.measure-again').waitFor();
    assert.equal(await page.evaluate(() => 'gtag' in window || document.cookie.includes('_ga')), false, 'gone after withdrawing');
    await context.close();
  },

  async 'never for someone signed in to the admin'() {
    const { context, page, asked } = await visit();
    await page.goto(`${base}/admin/`);
    await page.locator('input[type=password]').fill('local');
    await page.keyboard.press('Enter');
    await page.getByRole('link', { name: 'Settings' }).waitFor();
    await page.goto(`${base}/v/course`);
    await page.locator('.pp-start').waitFor();
    assert.equal(await page.locator('.measure-ask').count(), 0);
    assert.deepEqual(asked, []);
    await context.close();
  },

  async 'a website with its own tags: player and iframe'() {
    const { context, page, sent } = await visit();
    await page.goto(`${site}/`);
    await page.locator('prestige-player .pp-start').click();
    await page.waitForFunction(() => window.dataLayer.some((item) => item.event === 'video_progress'), null, { timeout: 30000 });
    await page.locator('prestige-player .pp').press('k');
    const direct = (await sent()).google;
    assert.deepEqual(direct.map((item) => [item.event, item.video_milestone]), [['video_start', 'Start'], ['video_progress', '10%']]);
    assert.equal(direct[0].video_title, 'Course');

    await page.frameLocator('iframe').locator('.pp-start').click();
    await page.waitForFunction(() => window.dataLayer.some((item) => item[1] === 'video_progress'), null, { timeout: 30000 });
    const framed = (await sent()).google.filter((item) => item[0] === 'event');
    assert.deepEqual(framed.map((item) => item[1]), ['video_start', 'video_progress']);
    assert.equal(framed[0][2].video_title, 'Second');
    await page.goto('about:blank');
    await page.waitForTimeout(1000);
    const stats = await (await fetch(`${base}/api/stats`, { headers: admin })).json();
    assert.ok(stats.some((item) => item.videoId === 'course'), 'the admin still gets its own report');
    await context.close();
  },
};

try {
  await put('/api/settings', { sites: [site], defaultStyle: null, tags: { measurementId: 'G-TEST1234', pixelId: '1234567890', privacyUrl: 'https://school.example.com/privacy' } });
  await put('/api/media/course', { title: 'Course', published: true, config: { src: VIDEO, poster: VIDEO.replace('manifest/video.m3u8', 'thumbnails/thumbnail.jpg?time=30s&height=1080'), preset: { emailCapture: { enabled: true, at: 12 } } } });
  await put('/api/media/second', { title: 'Second', published: true, config: { src: VIDEO } });
  const results = await Promise.allSettled(Object.values(checks).map((check) => check()));
  results.forEach((result, index) => {
    if (result.status === 'rejected') failed = true;
    console.log(result.status === 'fulfilled' ? `ok     ${Object.keys(checks)[index]}` : `FAIL   ${Object.keys(checks)[index]}: ${result.reason.message}`);
  });
  if (failed) console.log(log());
} catch (error) {
  failed = true;
  console.log(`FAIL   ${error.message}\n${log()}`);
}
await browser.close();
website.close();
stop();
process.exit(failed ? 1 : 0);
