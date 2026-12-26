// Speelt echte video's af in Chromium en controleert dat de knoppen doen wat ze zeggen. Heeft internet nodig.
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
  const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: 'nl-NL', deviceScaleFactor: Number(process.env.SCALE ?? 1), ...options });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(url);
  const player = page.locator('.screen .pp');
  const time = async () => Number(await player.getByRole('slider', { name: 'Positie in de video' }).getAttribute('aria-valuenow'));
  const waitTime = async (minimum, label = 'speelt') => {
    const until = Date.now() + 20000;
    while (Date.now() < until) {
      if (await time() >= minimum) return;
      await page.waitForTimeout(200);
    }
    await page.screenshot({ path: `${shots}/vastgelopen-${Date.now()}.png` });
    assert.fail(`${label}: positie bleef op ${await time()}, verwacht minstens ${minimum}`);
  };
  return { page, player, time, waitTime, errors, shot: (name) => page.screenshot({ path: `${shots}/${name}.png` }) };
}
const button = (player, name) => player.getByRole('button', { name, exact: true });

async function source(name) {
  const { page, player, time, waitTime, errors, shot } = await open();
  await page.getByRole('button', { name, exact: true }).click();
  await player.locator('.pp-start').click();
  // YouTube weigert verkeer van servers af en toe willekeurig; een kijker thuis merkt dat niet.
  if (name === 'YouTube') {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const refused = await player.getByText(/YouTube speelt deze video hier niet af/).waitFor({ timeout: 4000 }).then(() => true, () => false);
      if (!refused) break;
      await button(player, 'Opnieuw proberen').click();
    }
  }
  await waitTime(1, name);
  const slider = player.getByRole('slider', { name: 'Positie in de video' });
  await player.hover();
  await shot(`bron-${name.toLowerCase()}`);
  await slider.focus();
  const before = await time();
  await page.keyboard.press('ArrowRight');
  await waitTime(before + 3, `${name} spoelen`);
  await player.hover({ position: { x: 300, y: 200 } });
  await button(player, 'Pauzeren').click();
  await button(player, 'Afspelen').first().waitFor();
  const paused = await time();
  await page.waitForTimeout(900);
  assert.ok(Math.abs(await time() - paused) < 0.7, `${name}: pauze houdt de video stil`);
  assert.deepEqual(errors, []);
}

const tests = {
  ...Object.fromEntries(['Cloudflare', 'YouTube', 'Loom', 'Vimeo', 'Mp4', 'HLS'].map((name) => [`bron ${name}`, () => source(name)])),

  'hoofdstuk, ondertitels, zoeken, snelheid en kwaliteit': async () => {
    const { page, player, time, waitTime, shot } = await open();
    await player.locator('.pp-start').click();
    await waitTime(0.6);
    await button(player, 'Hoofdstukken').click();
    await player.getByRole('button', { name: /Midden/ }).click();
    await waitTime(10, 'hoofdstuk');
    await button(player, 'Ondertitels').click();
    await player.getByRole('button', { name: 'Nederlands' }).click();
    await player.locator('.pp-captions').getByText(/Zoek op een woord/).waitFor();
    await shot('ondertitels');
    await button(player, 'Zoeken in ondertitels').click();
    await player.getByRole('searchbox').fill('formulir');
    await shot('zoeken');
    await player.getByRole('button', { name: /formulier/ }).click();
    await waitTime(22, 'zoekresultaat');
    await button(player, 'Snelheid').click();
    await player.getByRole('button', { name: '2x', exact: true }).click();
    assert.equal(await page.evaluate(() => document.querySelector('.screen video').playbackRate), 2);
    await button(player, 'Kwaliteit').click();
    await player.getByRole('button', { name: '360p' }).click();
    await page.getByRole('button', { name: '0:10', exact: true }).click();
    assert.ok(await time() < 12, 'tijdlink springt terug');
    await page.waitForFunction(() => document.querySelector('.screen video').videoHeight === 360, null, { timeout: 15000 });
  },

  'e-mailformulier, watermerk, actiebalk en aanbod': async () => {
    const { page, player, waitTime, shot } = await open();
    await page.getByRole('button', { name: 'Mp4', exact: true }).click();
    for (const name of [/E-mailadres vragen/, /Aanbod/, /Actiebalk/]) await page.getByRole('checkbox', { name }).check();
    await player.locator('.pp-start').click();
    const field = player.getByRole('textbox', { name: 'E-mailadres' });
    await field.waitFor({ timeout: 15000 });
    await shot('email');
    await field.fill('kijker@voorbeeld.nl');
    await page.keyboard.press('Enter');
    await waitTime(3, 'na het formulier');
    await page.getByRole('checkbox', { name: /Watermerk/ }).check();
    await player.locator('.pp-watermark').getByText('kijker@voorbeeld.nl').waitFor();
    await shot('watermerk');
    await player.getByText('Klaar voor de volgende stap?').waitFor({ timeout: 15000 });
    await shot('aanbod');
    await button(player, 'Opnieuw bekijken').last().click();
    await waitTime(1, 'opnieuw');
  },

  'toetsenbord en volledig scherm': async () => {
    const { page, player, time, waitTime } = await open();
    await player.locator('.pp-start').click();
    await waitTime(0.6);
    await page.keyboard.press('k');
    await button(player, 'Afspelen').first().waitFor();
    await page.keyboard.press('l');
    assert.ok(await time() > 9);
    await page.keyboard.press('m');
    await button(player, 'Geluid aan').waitFor();
    await page.keyboard.press('f');
    await page.waitForFunction(() => document.fullscreenElement?.classList.contains('pp'));
    await page.keyboard.press('f');
    await page.waitForFunction(() => !document.fullscreenElement);
  },

  'vastzetten bij scrollen en kijkcijfers': async () => {
    const { page, player, waitTime, shot } = await open();
    await page.getByRole('checkbox', { name: /Meebewegen/ }).check();
    await player.locator('.pp-start').click();
    await waitTime(1);
    await page.mouse.move(640, 400);
    await page.mouse.wheel(0, 1300);
    await page.locator('.pp[data-sticky]').waitFor();
    await shot('vastgezet');
    await page.locator('.pp-report').waitFor({ timeout: 25000 });
    await page.locator('.pp-report').scrollIntoViewIfNeeded();
    await shot('kijkcijfers');
  },

  'uiterlijk per skin': async () => {
    const { page, player, waitTime } = await open();
    await player.locator('.pp-start').click();
    await waitTime(0.6);
    for (const name of ['Modern', 'Zakelijk', 'Gestapeld', 'Eenvoudig', 'Zwevend']) {
      await page.getByRole('button', { name, exact: true }).click();
      await player.locator('.pp-stage').hover();
      await page.waitForTimeout(250);
      await player.screenshot({ path: `${shots}/skin-${name.toLowerCase()}.png` });
    }
  },

  'playlist, popup en audio': async () => {
    const { page, shot } = await open();
    const list = page.locator('.pp-playlist');
    await list.scrollIntoViewIfNeeded();
    await list.getByRole('button', { name: /Aan de slag/ }).first().click();
    await list.getByText(/Hierna: Verdieping/).waitFor({ timeout: 25000 });
    await shot('playlist');
    await page.getByRole('button', { name: 'Bekijk de video' }).click();
    const dialog = page.getByRole('dialog');
    await page.waitForFunction(() => document.querySelector('dialog video')?.currentTime > 0.5, null, { timeout: 20000 });
    await shot('popup');
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    const audio = page.locator('.pp[data-audio]');
    await button(audio, 'Afspelen').click();
    await page.waitForFunction(() => document.querySelector('.pp[data-audio] :is(audio, video)')?.currentTime > 0.3, null, { timeout: 15000 });
    await shot('audio');
  },

  'telefoon': async () => {
    const { page, player, waitTime, shot } = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await player.locator('.pp-start').tap();
    await waitTime(1);
    await shot('telefoon');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert.ok(overflow <= 0, `pagina is ${overflow}px te breed`);
    const cut = await player.evaluate((root) => {
      const { right } = root.getBoundingClientRect();
      return [...root.querySelectorAll('.pp-button')].filter((item) => item.getBoundingClientRect().right > right + 1).length;
    });
    assert.equal(cut, 0, 'knoppen vallen buiten de speler');
    await page.screenshot({ path: `${shots}/telefoon-hele-pagina.png`, fullPage: true });
  },
};

const only = process.argv[2];
const chosen = Object.entries(tests).filter(([name]) => !only || name.includes(only));
let failed = 0;
const queue = [...chosen];
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let next = queue.shift(); next; next = queue.shift()) {
    try {
      await next[1]();
      console.log(`goed   ${next[0]}`);
    } catch (error) {
      failed += 1;
      console.log(`FOUT   ${next[0]}\n       ${String(error.message).split('\n').slice(0, 6).join('\n       ')}`);
    }
  }
}));
await browser.close();
await server.close();
console.log(`${chosen.length - failed} van ${chosen.length} goed`);
process.exit(failed ? 1 : 0);
