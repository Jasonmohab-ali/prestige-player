// Speelt na wat iemand met de ontwikkelaarstools van de browser probeert om een video met kopieerslot op te slaan.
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
  const saved = await fetch(`${base}/api/media/les`, {
    method: 'PUT', headers: { Authorization: 'Bearer lokaal' },
    body: JSON.stringify({ title: 'Les voor leden', published: true, private: true, protected: true, config: { src: VIDEO } }),
  });
  assert.equal(saved.status, 200, await saved.text());

  const member = await browser.newContext({ viewport: { width: 1200, height: 860 } });
  await member.addCookies([{ name: 'lid', value: encodeURIComponent('kijker@voorbeeld.nl'), url: base }]);
  const page = await member.newPage();
  const traffic = [];
  page.on('response', (response) => traffic.push(response.body().catch(() => Buffer.alloc(0)).then((body) => ({ url: response.url(), type: response.request().resourceType(), post: response.request().postData(), body: body.toString('latin1') }))));
  await page.goto(`${base}/v/les`);
  await page.locator('.pp-start').click();
  await play(page);
  const seen = (await Promise.all(traffic.slice())).filter((item) => !item.url.endsWith('.js'));
  const parts = seen.filter((item) => item.url === `${base}/api/part`);
  assert.ok(parts.length > 4, 'de video komt in stukjes binnen');
  assert.deepEqual(seen.filter((item) => READABLE.test(item.body) && item.type !== 'image').map((item) => item.url), [], 'geen leesbare video of link in het netwerkverkeer');
  assert.deepEqual(seen.filter((item) => !item.url.startsWith(base) && !item.url.startsWith('blob:')).map((item) => item.url), [], 'geen verzoek naar de videodienst zelf');
  console.log(`goed   netwerktab: ${parts.length} stukjes, allemaal versleuteld, geen videolink`);

  const replay = await fetch(`${base}/api/part`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: parts.at(-1).post });
  assert.equal(READABLE.test(Buffer.from(await replay.arrayBuffer()).toString('latin1')), false, 'een gekopieerd verzoek geeft alleen versleutelde gegevens');
  assert.equal((await fetch(`${base}/api/part`)).ok, false);
  assert.equal(await page.evaluate(() => fetch(document.querySelector('video').src).then(() => true, () => false)), false, 'het adres in de video-tag is niet te downloaden');
  console.log('goed   verzoek nabootsen en bron van de video-tag openen leveren niets op');

  assert.equal(await page.evaluate(() => document.querySelector('.pp-surface').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))), false, 'rechtsklik doet niets');
  assert.equal(await page.evaluate(() => document.querySelector('video').disablePictureInPicture), true);
  assert.match(await page.locator('.pp-watermark').innerText(), /^kijker@voorbeeld\.nl [A-Z2-9]{6}$/);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/kopieerslot.png` });
  console.log('goed   rechtsklik uit, los venster uit, e-mailadres en kijkcode in beeld');

  const code = (await page.locator('.pp-watermark').innerText()).split(' ')[1];
  const found = await (await fetch(`${base}/api/plays/${code}`, { headers: { Authorization: 'Bearer lokaal' } })).json();
  assert.equal(found.viewer, 'kijker@voorbeeld.nl');
  assert.equal((await fetch(`${base}/api/plays/${code}`)).status, 401);

  const tampers = {
    weghalen: () => document.querySelector('.pp-watermark').remove(),
    'doorzichtig maken': () => { document.querySelector('.pp-watermark').style.opacity = '0'; },
    wegschuiven: () => { document.querySelector('.pp-watermark').style.transform = 'translate(-9999px)'; },
    'tekst wijzigen': () => { document.querySelector('.pp-watermark span').textContent = 'iemand anders'; },
  };
  await Promise.all(Object.entries(tampers).map(async ([name, tamper]) => {
    const tab = await member.newPage();
    await tab.goto(`${base}/v/les`);
    await tab.locator('.pp-start').click();
    await tab.locator('.pp-watermark').waitFor({ timeout: 20000 });
    await tab.waitForFunction(() => !document.querySelector('video').paused);
    await tab.evaluate(tamper);
    await tab.getByText('De video is gestopt omdat het watermerk is weggehaald.').waitFor({ timeout: 8000 }).catch(() => { throw new Error(`watermerk ${name} stopt de video niet`); });
    assert.equal(await playing(tab), false);
  }));
  console.log('goed   watermerk weghalen, doorzichtig maken, wegschuiven of wijzigen stopt de video');

  const stranger = await (await browser.newContext()).newPage();
  assert.equal((await stranger.goto(`${base}/v/les`)).status(), 403);
  assert.equal(await stranger.evaluate(() => fetch('/api/play/les', { method: 'POST', body: '{}' }).then((response) => response.status)), 403);
  console.log('goed   doorgestuurde link werkt niet voor iemand anders');
} catch (error) {
  failed = true;
  console.log(`FOUT   ${error.message}\n${log()}`);
}
await browser.close();
stop();
process.exit(failed ? 1 : 0);
