// Doorloopt het beheer zoals een gebruiker: inloggen, stijl maken, video toevoegen, publiceren en op een andere website tonen.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const base = 'http://localhost:8798';
const state = mkdtempSync(join(tmpdir(), 'prestige-beheer-'));
const wrangler = 'node_modules/.bin/wrangler';
const VIDEO = 'https://customer-m033z5x00ks6nunl.cloudflarestream.com/b236bde30eb07b9d01318940e5fc3eda/manifest/video.m3u8';
execFileSync(wrangler, ['d1', 'migrations', 'apply', 'prestige-player', '--local', '--persist-to', state], { stdio: 'pipe', env: { ...process.env, CI: '1' } });
const server = spawn(wrangler, ['dev', '--port', '8798', '--persist-to', state, '--var', 'ADMIN_TOKEN:lokaal'], { stdio: ['ignore', 'pipe', 'pipe'] });
let output = '';
for (const stream of [server.stdout, server.stderr]) stream.on('data', (chunk) => { output += chunk; });
const site = createServer((_request, response) => {
  response.setHeader('Content-Type', 'text/html; charset=utf-8');
  response.end(`<!doctype html><body style="margin:40px;font-family:sans-serif"><script type="module" src="${base}/prestige-player.js"></script>
    <prestige-player media="welkom-bij-de-cursus"></prestige-player>
    <iframe src="${base}/embed/welkom-bij-de-cursus" title="Welkom" allow="autoplay; fullscreen" style="width:100%;aspect-ratio:16/9;border:0;margin-top:40px"></iframe>`);
}).listen(5197);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: Number(process.env.SCALE ?? 1) });
page.setDefaultTimeout(8000);
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
const shot = async (name) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
const open = (title) => page.locator('summary', { hasText: new RegExp(`^${title}$`) }).click();
const range = async (label, value) => page.getByRole('slider', { name: label, exact: true }).fill(String(value));
const saved = () => page.getByText('Alles is opgeslagen').waitFor();
const variable = (name) => page.locator('.hall .pp').evaluate((element, key) => element.style.getPropertyValue(key), name);
let failed = false;

try {
  for (let attempt = 0; ; attempt += 1) {
    if (await fetch(`${base}/api/session`).then((response) => response.ok, () => false)) break;
    assert.ok(attempt < 60, 'Worker start niet');
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  await page.goto(base);
  await page.getByLabel('Wachtwoord').fill('fout');
  await page.keyboard.press('Enter');
  await page.getByText('Dit wachtwoord klopt niet.').waitFor();
  errors.length = 0;
  await page.getByLabel('Wachtwoord').fill('lokaal');
  await page.keyboard.press('Enter');
  await page.getByText("Nog geen video's").waitFor();
  console.log('goed   inloggen');

  await page.getByRole('link', { name: 'Stijlen' }).click();
  await page.getByText('Nieuwe stijl beginnen met').waitFor();
  await page.waitForTimeout(1500);
  await shot('beheer-stijlen');
  await page.getByRole('link', { name: 'Zacht' }).click();
  await page.getByLabel('Naam', { exact: true }).fill('Mijn stijl');
  await range('Ronding van de speler', 40);
  assert.equal(await variable('--pp-radius'), '40px');
  await page.getByLabel('Merkkleur', { exact: true }).fill('#0f7a5a');
  assert.equal(await variable('--pp-brand'), '#0f7a5a');
  await open('Startscherm');
  await page.getByRole('radio', { name: 'Breed' }).check();
  await page.locator('.hall .pp-start[data-shape="wide"]').waitFor();
  await page.waitForTimeout(800);
  await shot('beheer-stijl');
  await open('Kleur en vorm');
  await open('Startscherm');
  await open('Laadsymbool');
  await page.getByRole('group', { name: 'Voorbeeld bekijken' }).getByRole('button', { name: 'Laadsymbool' }).click();
  await page.getByRole('radio', { name: 'Balkjes' }).check();
  await page.locator('.hall .pp-loader[data-kind="bars"]').waitFor();
  await shot('beheer-laadsymbool');
  await open('Watermerk');
  await page.getByText('Watermerk tonen').click();
  await page.locator('input[type=file]').last().setInputFiles({ name: 'merk.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><circle cx="40" cy="40" r="36" fill="#fff"/></svg>') });
  await page.getByAltText('Gekozen: afbeelding').waitFor();
  await page.getByRole('button', { name: 'Startscherm' }).click();
  await page.getByRole('button', { name: 'Afspelen', exact: true }).click();
  await page.locator('.hall .pp-watermark img').waitFor({ timeout: 20000 });
  assert.ok(await page.locator('.hall .pp-watermark img').evaluate((image) => image.naturalWidth > 0), 'geüpload watermerk laadt');
  await page.waitForFunction(() => document.querySelector('.hall video')?.currentTime > 1, null, { timeout: 20000 });
  await page.locator('.hall .pp').hover();
  await shot('beheer-watermerk');
  await page.getByRole('button', { name: 'Opslaan' }).click();
  await saved();
  await page.waitForURL(/stijlen\/mijn-stijl$/);
  console.log('goed   stijl maken met ronding, kleur, startknop, laadsymbool en watermerk');

  await page.getByRole('link', { name: "Video's" }).first().click();
  await page.getByRole('link', { name: 'Eerste video toevoegen' }).click();
  await page.getByLabel('Link naar de video').fill(VIDEO);
  await page.getByLabel('Titel').fill('Welkom bij de cursus');
  await page.getByRole('button', { name: 'Video toevoegen' }).click();
  await page.waitForURL(/videos\/welkom-bij-de-cursus$/);
  assert.equal(await variable('--pp-radius'), '40px', 'de standaardstijl geldt meteen');
  await page.getByText('Gepubliceerd', { exact: true }).click();
  await open('Hoofdstukken');
  await page.getByRole('button', { name: 'Hoofdstuk toevoegen' }).click();
  await page.getByLabel('Tijd', { exact: true }).fill('0:10');
  await page.getByRole('button', { name: 'Opslaan' }).click();
  await page.getByText(/mist een titel/).waitFor();
  await page.getByLabel('Titel van het hoofdstuk').fill('Aan de slag');
  await open('E-mailformulier');
  await page.getByText('E-mailadres vragen').click();
  await range('Moment in de video', 20);
  await page.getByLabel('Kop').fill('Verder kijken? Laat je e-mailadres achter');
  await page.getByRole('group', { name: 'Voorbeeld bekijken' }).getByRole('button', { name: 'E-mailformulier' }).click();
  await page.locator('.hall').getByRole('textbox', { name: 'E-mailadres' }).waitFor({ timeout: 20000 });
  await shot('beheer-video');
  await page.getByRole('button', { name: 'Opslaan' }).click();
  await saved();
  console.log('goed   video toevoegen, hoofdstuk, e-mailformulier en publiceren');

  await page.getByRole('link', { name: 'Instellingen' }).click();
  await page.getByLabel('Websites die de speler mogen gebruiken').fill('http://localhost:5197/pagina');
  await page.getByRole('button', { name: 'Opslaan' }).click();
  await saved();
  await shot('beheer-instellingen');
  assert.deepEqual(errors, [], 'geen fouten in het beheer');

  const visitor = await (await browser.newContext({ viewport: { width: 1000, height: 1200 } })).newPage();
  await visitor.goto('http://localhost:5197');
  const player = visitor.locator('prestige-player');
  await player.locator('.pp-start[data-shape="wide"]').click({ timeout: 15000 });
  await player.getByRole('textbox', { name: 'E-mailadres' }).fill('bezoeker@voorbeeld.nl', { timeout: 30000 });
  await visitor.keyboard.press('Enter');
  await visitor.waitForFunction(() => { const video = document.querySelector('prestige-player video'); return video && !video.paused && video.currentTime > 7; }, null, { timeout: 20000 });
  const frame = visitor.frameLocator('iframe');
  assert.equal(await frame.locator('.pp').evaluate((element) => Math.round(element.getBoundingClientRect().height) === window.innerHeight), true, 'speler vult het iframe');
  if (process.env.SHOTS) await visitor.screenshot({ path: `${process.env.SHOTS}/beheer-website.png` });
  await visitor.goto('about:blank');
  await visitor.waitForTimeout(1000);
  console.log('goed   zelfde speler op een andere website, los en als iframe');

  await page.getByRole('link', { name: 'Kijkcijfers' }).click();
  await page.getByRole('row', { name: /Welkom bij de cursus/ }).waitFor();
  await shot('beheer-kijkcijfers');
  await page.getByRole('link', { name: 'E-mailadressen' }).click();
  await page.getByText('bezoeker@voorbeeld.nl').waitFor();
  page.once('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: /bezoeker@voorbeeld.nl verwijderen/ }).click();
  await page.getByText('Nog geen e-mailadressen').waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('link', { name: 'Stijlen' }).click();
  await page.getByRole('link', { name: /Mijn stijl/ }).click();
  await page.locator('.hall .pp').waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'past op een telefoon');
  await page.waitForTimeout(800);
  await shot('beheer-telefoon');
  await page.getByRole('button', { name: 'Uitloggen' }).click();
  await page.getByLabel('Wachtwoord').waitFor();
  console.log('goed   kijkcijfers, e-mailadressen, telefoon en uitloggen');
} catch (error) {
  failed = true;
  await shot('beheer-fout');
  console.log(`FOUT   ${error.message}\n${errors.join('\n')}\n${output.slice(-1200)}`);
}
await browser.close();
site.close();
server.kill('SIGTERM');
rmSync(state, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
