// Replays what someone might try with the browser's developer tools to save a video with a copy lock.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startWorker, VIDEO } from './start-worker.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const { base, stop, log } = await startWorker(8799);
const browser = await chromium.launch();
const READABLE = /#EXTM3U|cloudflarestream|videodelivery|ftyp|moof|mdat|WEBVTT/;
const play = (page) => page.waitForFunction(() => document.querySelector('video')?.currentTime > 5, null, { timeout: 25000 });
const playing = (page) => page.evaluate(() => { const video = document.querySelector('video'); return video !== null && !video.paused; });
let failed = false;

try {
  const saved = await fetch(`${base}/api/media/lesson`, {
    method: 'PUT', headers: { Authorization: 'Bearer local' },
    body: JSON.stringify({ title: 'Members lesson', published: true, private: true, protected: true, config: { src: VIDEO } }),
  });
  assert.equal(saved.status, 200, await saved.text());

  const member = await browser.newContext({ viewport: { width: 1200, height: 860 } });
  await member.addCookies([{ name: 'member', value: encodeURIComponent('viewer@example.com'), url: base }]);
  const page = await member.newPage();
  const traffic = [];
  page.on('response', (response) => traffic.push(response.body().catch(() => Buffer.alloc(0)).then((body) => ({ url: response.url(), type: response.request().resourceType(), post: response.request().postData(), body: body.toString('latin1') }))));
  await page.goto(`${base}/v/lesson`);
  await page.locator('.pp-start').click();
  await play(page);
  const seen = (await Promise.all(traffic.slice())).filter((item) => !item.url.endsWith('.js'));
  const parts = seen.filter((item) => item.url === `${base}/api/part`);
  assert.ok(parts.length > 4, 'the video arrives in pieces');
  assert.deepEqual(seen.filter((item) => READABLE.test(item.body) && item.type !== 'image').map((item) => item.url), [], 'no readable video or link in the network traffic');
  assert.deepEqual(seen.filter((item) => !item.url.startsWith(base) && !item.url.startsWith('blob:')).map((item) => item.url), [], 'no request to the video service itself');
  console.log(`ok     network tab: ${parts.length} pieces, all encrypted, no video link`);

  const replay = await fetch(`${base}/api/part`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: parts.at(-1).post });
  assert.equal(READABLE.test(Buffer.from(await replay.arrayBuffer()).toString('latin1')), false, 'a copied request only returns encrypted data');
  assert.equal((await fetch(`${base}/api/part`)).ok, false);
  assert.equal(await page.evaluate(() => fetch(document.querySelector('video').src).then(() => true, () => false)), false, 'the address in the video tag cannot be downloaded');
  console.log("ok     replaying a request and opening the video tag's source yield nothing");

  assert.equal(await page.evaluate(() => document.querySelector('.pp-surface').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))), false, 'right-click does nothing');
  assert.equal(await page.evaluate(() => document.querySelector('video').disablePictureInPicture), true);
  assert.match(await page.locator('.pp-watermark').innerText(), /^viewer@example\.com [A-Z2-9]{6}$/);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/copy-lock.png` });
  console.log('ok     right-click off, separate window off, email address and viewer code in the picture');

  const code = (await page.locator('.pp-watermark').innerText()).split(' ')[1];
  const found = await (await fetch(`${base}/api/plays/${code}`, { headers: { Authorization: 'Bearer local' } })).json();
  assert.equal(found.viewer, 'viewer@example.com');
  assert.equal((await fetch(`${base}/api/plays/${code}`)).status, 401);

  const tampers = {
    remove: () => document.querySelector('.pp-watermark').remove(),
    'make transparent': () => { document.querySelector('.pp-watermark').style.opacity = '0'; },
    move: () => { document.querySelector('.pp-watermark').style.transform = 'translate(-9999px)'; },
    'change text': () => { document.querySelector('.pp-watermark span').textContent = 'someone else'; },
  };
  await Promise.all(Object.entries(tampers).map(async ([name, tamper]) => {
    const tab = await member.newPage();
    await tab.goto(`${base}/v/lesson`);
    await tab.locator('.pp-start').click();
    await tab.locator('.pp-watermark').waitFor({ timeout: 20000 });
    await tab.waitForFunction(() => !document.querySelector('video').paused);
    await tab.evaluate(tamper);
    await tab.getByText('The video stopped because the watermark was removed.').waitFor({ timeout: 8000 }).catch(() => { throw new Error(`watermark ${name} does not stop the video`); });
    assert.equal(await playing(tab), false);
  }));
  console.log('ok     removing, hiding, moving or changing the watermark stops the video');

  const stranger = await (await browser.newContext()).newPage();
  assert.equal((await stranger.goto(`${base}/v/lesson`)).status(), 403);
  assert.equal(await stranger.evaluate(() => fetch('/api/play/lesson', { method: 'POST', body: '{}' }).then((response) => response.status)), 403);
  console.log('ok     a forwarded link does not work for someone else');
} catch (error) {
  failed = true;
  console.log(`FAIL   ${error.message}\n${log()}`);
}
await browser.close();
stop();
process.exit(failed ? 1 : 0);
