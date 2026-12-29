// Plays real videos in Chromium and checks that the buttons do what they say. Needs internet.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)('playwright');
const shots = process.env.SHOTS ?? 'test-results';
mkdirSync(shots, { recursive: true });
const server = await createServer({ configFile: 'vite.demo.config.ts', root: 'demo', logLevel: 'error' });
await server.listen();
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch();

async function open(options = {}) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: 'en', deviceScaleFactor: Number(process.env.SCALE ?? 1), ...options });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(url);
  const player = page.locator('.screen .pp');
  const time = async () => Number(await player.getByRole('slider', { name: 'Position in the video' }).getAttribute('aria-valuenow'));
  const waitTime = async (minimum, label = 'playing') => {
    const until = Date.now() + 20000;
    while (Date.now() < until) {
      if (await time() >= minimum) return;
      await page.waitForTimeout(200);
    }
    await page.screenshot({ path: `${shots}/stuck-${Date.now()}.png` });
    assert.fail(`${label}: position stayed at ${await time()}, expected at least ${minimum}`);
  };
  return { page, player, time, waitTime, errors, shot: (name) => page.screenshot({ path: `${shots}/${name}.png` }) };
}
const button = (player, name) => player.getByRole('button', { name, exact: true });

async function source(name) {
  const { page, player, time, waitTime, errors, shot } = await open();
  await page.getByRole('button', { name, exact: true }).click();
  await player.locator('.pp-start').click();
  // YouTube sometimes refuses traffic from servers at random; a viewer at home does not notice.
  if (name === 'YouTube') {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const refused = await player.getByText(/YouTube will not play this video here/).waitFor({ timeout: 4000 }).then(() => true, () => false);
      if (!refused) break;
      await button(player, 'Try again').click();
    }
  }
  await waitTime(1, name);
  const slider = player.getByRole('slider', { name: 'Position in the video' });
  await player.hover();
  await shot(`source-${name.toLowerCase()}`);
  await slider.focus();
  const before = await time();
  await page.keyboard.press('ArrowRight');
  await waitTime(before + 3, `${name} seeking`);
  await player.hover({ position: { x: 300, y: 200 } });
  await button(player, 'Pause').click();
  await button(player, 'Play').first().waitFor();
  const paused = await time();
  await page.waitForTimeout(900);
  assert.ok(Math.abs(await time() - paused) < 0.7, `${name}: pause holds the video still`);
  assert.deepEqual(errors, []);
}

const tests = {
  ...Object.fromEntries(['Cloudflare', 'YouTube', 'Loom', 'Vimeo', 'Mp4', 'HLS'].map((name) => [`source ${name}`, () => source(name)])),

  'chapters, captions, search, speed and quality': async () => {
    const { page, player, time, waitTime, shot } = await open();
    await player.locator('.pp-start').click();
    await waitTime(0.6);
    await button(player, 'Chapters').click();
    await player.getByRole('button', { name: /Middle/ }).click();
    await waitTime(10, 'chapter');
    await button(player, 'Captions').click();
    await player.getByRole('button', { name: 'English' }).click();
    await player.locator('.pp-captions').getByText(/Search for a word/).waitFor();
    await shot('captions');
    await button(player, 'Search captions').click();
    await player.getByRole('searchbox').fill('offre');
    await shot('search');
    await player.getByRole('button', { name: /offer/ }).click();
    await waitTime(22, 'search result');
    await button(player, 'Speed').click();
    await player.getByRole('button', { name: '2x', exact: true }).click();
    assert.equal(await page.evaluate(() => document.querySelector('.screen video').playbackRate), 2);
    await button(player, 'Quality').click();
    await player.getByRole('button', { name: '360p' }).click();
    await page.getByRole('button', { name: '0:10', exact: true }).click();
    assert.ok(await time() < 12, 'timestamp jumps back');
    await page.waitForFunction(() => document.querySelector('.screen video').videoHeight === 360, null, { timeout: 15000 });
  },

  'email form, watermark, action bar and offer': async () => {
    const { page, player, waitTime, shot } = await open();
    await page.getByRole('button', { name: 'Mp4', exact: true }).click();
    for (const name of [/Ask for an email address/, /Offer/, /Action bar/]) await page.getByRole('checkbox', { name }).check();
    await player.locator('.pp-start').click();
    const field = player.getByRole('textbox', { name: 'Email address' });
    await field.waitFor({ timeout: 15000 });
    await shot('email');
    await field.fill('viewer@example.com');
    await page.keyboard.press('Enter');
    await waitTime(3, 'after the form');
    await page.getByRole('checkbox', { name: /Watermark/ }).check();
    await player.locator('.pp-watermark').getByText('viewer@example.com').waitFor();
    await shot('watermark');
    await player.getByText('Ready for the next step?').waitFor({ timeout: 15000 });
    await shot('offer');
    await button(player, 'Watch again').last().click();
    await waitTime(1, 'again');
  },

  'keyboard and fullscreen': async () => {
    const { page, player, time, waitTime } = await open();
    await player.locator('.pp-start').click();
    await waitTime(0.6);
    await page.keyboard.press('k');
    await button(player, 'Play').first().waitFor();
    await page.keyboard.press('l');
    assert.ok(await time() > 9);
    await page.keyboard.press('m');
    await button(player, 'Unmute').waitFor();
    await page.keyboard.press('f');
    await page.waitForFunction(() => document.fullscreenElement?.classList.contains('pp'));
    await page.keyboard.press('f');
    await page.waitForFunction(() => !document.fullscreenElement);
  },

  'most watched graph, pictures on the timeline and glow': async () => {
    const { page, player, waitTime, errors, shot } = await open();
    await page.getByRole('button', { name: 'Mp4', exact: true }).click();
    for (const name of [/Most watched parts/, /Glow/]) await page.getByRole('checkbox', { name }).check();
    await player.locator('.pp-start').click();
    await waitTime(1);
    await player.getByRole('slider', { name: 'Position in the video' }).hover();
    await player.locator('.pp-popularity path').first().waitFor();
    await player.locator('.pp-tip .pp-thumbnail').waitFor();
    await player.scrollIntoViewIfNeeded();
    const box = await player.locator('.pp-stage').boundingBox();
    const side = (await page.screenshot({ clip: { x: box.x, y: box.y + 4, width: box.width / 2, height: 24 } })).toString('base64');
    const colors = await page.evaluate(async (data) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
      const context = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height }).getContext('2d');
      context.drawImage(image, 0, 0);
      return new Set(new Uint32Array(context.getImageData(0, 0, image.width, image.height).data.buffer)).size;
    }, side);
    assert.ok(colors > 10, 'the glow has the colors of the video');
    await player.getByRole('slider', { name: 'Position in the video' }).hover({ position: { x: 260, y: 8 } });
    await page.waitForTimeout(300);
    await shot('graph-glow');
    for (const name of ['Modern', 'Business', 'Stacked', 'Simple', 'Floating']) {
      await page.getByRole('button', { name, exact: true }).click();
      await player.getByRole('slider', { name: 'Position in the video' }).hover();
      await page.waitForTimeout(250);
      await player.screenshot({ path: `${shots}/graph-${name.toLowerCase()}.png` });
    }
    assert.deepEqual(errors, []);
  },

  'lost connection': async () => {
    const { page, player, waitTime, shot } = await open();
    await page.getByRole('button', { name: 'HLS', exact: true }).click();
    await player.locator('.pp-start').click();
    await waitTime(1);
    await page.context().setOffline(true);
    await player.press('8');
    await player.getByText(/continues by itself/).waitFor({ timeout: 30000 });
    await shot('offline');
    await page.context().setOffline(false);
    await player.getByText(/continues by itself/).waitFor({ state: 'detached' });
    // The buttons are out of view by now, so ask the video itself.
    await page.waitForFunction(() => document.querySelector('.screen video')?.currentTime > 509, null, { timeout: 15000 });
  },

  'shortcut overview and holding the space bar': async () => {
    const { page, player, time, waitTime, shot } = await open();
    await player.locator('.pp-start').click();
    await waitTime(0.6);
    const rate = () => page.evaluate(() => document.querySelector('.screen video').playbackRate);
    await page.keyboard.down(' ');
    await page.keyboard.down(' ');
    assert.equal(await rate(), 2);
    await shot('fast');
    await page.keyboard.up(' ');
    assert.equal(await rate(), 1);
    await page.keyboard.press('5');
    assert.ok(await time() > 10);
    await page.keyboard.press('?');
    await player.getByRole('dialog', { name: 'Keyboard shortcuts' }).waitFor();
    await shot('shortcuts');
    await page.keyboard.press('Escape');
    await player.getByRole('dialog').waitFor({ state: 'detached' });
  },

  'gestures on a phone': async () => {
    const { page, player, time, waitTime, shot } = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await page.getByRole('checkbox', { name: /Most watched parts/ }).check();
    await player.locator('.pp-start').tap();
    await waitTime(1);
    const box = await player.locator('.pp-surface').boundingBox();
    const at = (share) => ({ x: box.x + box.width * share, y: box.y + box.height * 0.45 });
    const session = await page.context().newCDPSession(page);
    const touch = (type, ...touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
    const tap = async (share) => { await touch('touchStart', at(share)); await touch('touchEnd'); };
    await page.waitForTimeout(600);
    const before = await time();
    await tap(0.85);
    await tap(0.85);
    await player.locator('.pp-skipped').waitFor();
    await shot('phone-double-tap');
    assert.ok(await time() >= before + 9, 'a double tap skips ahead');
    assert.equal(await page.evaluate(() => document.querySelector('.screen video').paused), false);
    await page.waitForTimeout(900);
    const start = await time();
    await touch('touchStart', at(0.8));
    for (const share of [0.75, 0.7, 0.65, 0.6]) await touch('touchMove', at(share));
    await player.locator('.pp-swipe').waitFor();
    await page.waitForTimeout(700);
    await shot('phone-swipe');
    await touch('touchEnd');
    assert.ok(await time() < start - 5, 'a swipe to the left goes back');
    await page.waitForTimeout(500);
    await touch('touchStart', at(0.5));
    await player.locator('.pp-fast').waitFor();
    await shot('phone-hold');
    assert.equal(await page.evaluate(() => document.querySelector('.screen video').playbackRate), 2);
    await touch('touchEnd');
    await page.waitForFunction(() => document.querySelector('.screen video').playbackRate === 1);
    assert.equal(await page.evaluate(() => document.querySelector('.screen video').paused), false);
  },

  'docking on scroll and analytics': async () => {
    const { page, player, waitTime, shot } = await open();
    await page.getByRole('checkbox', { name: /Stick to the corner/ }).check();
    await player.locator('.pp-start').click();
    await waitTime(1);
    await page.mouse.move(640, 400);
    await page.mouse.wheel(0, 1300);
    await page.locator('.pp[data-sticky]').waitFor();
    await shot('docked');
    await page.locator('.pp-report').waitFor({ timeout: 25000 });
    await page.locator('.pp-report').scrollIntoViewIfNeeded();
    await shot('analytics');
  },

  'look per skin': async () => {
    const { page, player, waitTime } = await open();
    await player.locator('.pp-start').click();
    await waitTime(0.6);
    for (const name of ['Modern', 'Business', 'Stacked', 'Simple', 'Floating']) {
      await page.getByRole('button', { name, exact: true }).click();
      await player.locator('.pp-stage').hover();
      await page.waitForTimeout(250);
      await player.screenshot({ path: `${shots}/skin-${name.toLowerCase()}.png` });
    }
  },

  'playlist, popup and audio': async () => {
    const { page, shot } = await open();
    const list = page.locator('.pp-playlist');
    await list.scrollIntoViewIfNeeded();
    await list.getByRole('button', { name: /Getting started/ }).first().click();
    await list.getByText(/Up next: Going deeper/).waitFor({ timeout: 25000 });
    await shot('playlist');
    await page.getByRole('button', { name: 'Watch the video' }).click();
    const dialog = page.getByRole('dialog');
    await page.waitForFunction(() => document.querySelector('dialog video')?.currentTime > 0.5, null, { timeout: 20000 });
    await shot('popup');
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    const audio = page.locator('.pp[data-audio]');
    await button(audio, 'Play').click();
    await page.waitForFunction(() => document.querySelector('.pp[data-audio] :is(audio, video)')?.currentTime > 0.3, null, { timeout: 15000 });
    await shot('audio');
  },

  'phone': async () => {
    const { page, player, waitTime, shot } = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await player.locator('.pp-start').tap();
    await waitTime(1);
    await shot('phone');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(overflow <= 0, `page is ${overflow}px too wide`);
    const cut = await player.evaluate((root) => {
      const { right } = root.getBoundingClientRect();
      return [...root.querySelectorAll('.pp-button')].filter((item) => item.getBoundingClientRect().right > right + 1).length;
    });
    assert.equal(cut, 0, 'buttons fall outside the player');
    await page.screenshot({ path: `${shots}/phone-full-page.png`, fullPage: true });
  },
};

const only = process.argv[2];
const chosen = Object.entries(tests).filter(([name]) => !only || name.includes(only));
let failed = 0;
// Only one page at a time can be fullscreen in a browser, so that test runs by itself at the end.
const alone = chosen.filter(([name]) => name.includes('fullscreen'));
const work = async (queue) => {
  for (let next = queue.shift(); next; next = queue.shift()) {
    try {
      await next[1]();
      console.log(`ok     ${next[0]}`);
    } catch (error) {
      failed += 1;
      console.log(`FAIL   ${next[0]}\n       ${String(error.message).split('\n').slice(0, 6).join('\n       ')}`);
    }
  }
};
const together = chosen.filter((test) => !alone.includes(test));
await Promise.all(Array.from({ length: 4 }, () => work(together)));
await work(alone);
await browser.close();
await server.close();
console.log(`${chosen.length - failed} of ${chosen.length} ok`);
process.exit(failed ? 1 : 0);
