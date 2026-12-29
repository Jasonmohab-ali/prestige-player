// Runs the Worker locally and plays a video through the instant page and through plain HTML without React.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startWorker, VIDEO } from './start-worker.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const { base, stop, log } = await startWorker(8799);
const admin = { Authorization: 'Bearer local', 'Content-Type': 'application/json' };
const browser = await chromium.launch();
let failed = false;

try {
  const config = {
    src: VIDEO,
    description: 'A short sample video.', preset: { emailCapture: { enabled: true, at: 5 } },
  };
  const saved = await fetch(`${base}/api/media/welcome`, { method: 'PUT', headers: admin, body: JSON.stringify({ title: 'Welcome', published: true, config }) });
  assert.equal(saved.status, 200);

  const page = await browser.newPage({ viewport: { width: 1200, height: 860 } });
  await page.goto(`${base}/v/welcome`);
  await page.locator('.pp-start').click();
  await page.waitForFunction(() => document.activeElement?.matches('input[type=email]'), null, { timeout: 20000 });
  await page.getByRole('textbox', { name: 'Email address' }).fill('viewer@example.com');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('video')?.currentTime > 5, null, { timeout: 20000 });
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/instant-page.png` });
  await page.goto('about:blank');
  await new Promise((resolve) => setTimeout(resolve, 1000));
  const read = async (path) => (await fetch(base + path, { headers: admin })).json();
  const [stats] = await read('/api/stats');
  assert.equal(stats.videoId, 'welcome');
  assert.ok(stats.secondsWatched >= 4, 'watch time arrives when leaving the page');
  assert.equal((await read('/api/emails'))[0].email, 'viewer@example.com');
  console.log('ok     instant page, email and analytics');

  const startsAt = new Date(Date.now() + 8000).toISOString();
  const webinar = {
    src: VIDEO, preset: 'webinar',
    options: { webinar: { headline: 'How to build your first AI agent', text: 'A free training of 45 minutes.', startsAt }, stickyOffer: { enabled: true, at: '0:03', headline: 'Join the course', text: 'Starts on 1 March.', buttonText: 'See the course', link: '#offer' } },
  };
  await fetch(`${base}/api/media/webinar`, { method: 'PUT', headers: admin, body: JSON.stringify({ title: 'Webinar', published: true, config: webinar }) });
  for (const [size, width, height] of [['wide', 1200, 860], ['phone', 390, 844]]) {
    const guest = await (await browser.newContext({ viewport: { width, height } })).newPage();
    const snap = async (name) => { if (process.env.SHOTS) await guest.screenshot({ path: `${process.env.SHOTS}/webinar-${name}-${size}.png` }); };
    await guest.goto(`${base}/v/webinar`);
    await guest.getByRole('textbox', { name: 'Name' }).waitFor();
    await snap('register');
    assert.equal(await guest.locator('video').count(), 0, 'nothing loads before registering');
    await guest.getByRole('textbox', { name: 'Name' }).fill('Guest');
    await guest.getByRole('textbox', { name: 'Email address' }).fill(`${size}@example.com`);
    await guest.keyboard.press('Enter');
    if (size === 'wide') {
      await guest.getByRole('timer').waitFor();
      await snap('countdown');
    }
    const time = () => guest.evaluate(() => document.querySelector('video')?.currentTime ?? 0);
    await guest.waitForFunction(() => document.querySelector('video')?.currentTime > 1, null, { timeout: 25000 });
    await guest.locator('.pp').press('l');
    await guest.locator('.pp').press('End');
    await guest.evaluate(() => { document.querySelector('video').currentTime = 25; });
    await guest.waitForTimeout(700);
    assert.ok(await time() < 8, `skipping ahead has no effect, now at ${await time()}`);
    await guest.getByRole('link', { name: 'See the course' }).waitFor({ timeout: 15000 });
    await snap('offer');
    assert.ok(await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'page fits');
    await guest.close();
  }
  assert.equal((await read('/api/emails')).find((item) => item.email === 'wide@example.com').name, 'Guest');
  console.log('ok     webinar: registering, countdown, no skipping ahead and the offer');

  const session = {
    ...webinar, language: 'nl',
    options: { ...webinar.options, webinar: { headline: 'Bouw je eerste AI-agent', text: 'Een gratis training van 45 minuten.', schedule: 'choice', times: '10:00, 19:30', timeZone: 'Europe/Amsterdam', soon: true, live: true, replay: true } },
  };
  await fetch(`${base}/api/media/session`, { method: 'PUT', headers: admin, body: JSON.stringify({ title: 'Session', published: true, config: session }) });
  for (const [size, width, height] of [['wide', 1200, 860], ['phone', 390, 844]]) {
    const guest = await (await browser.newContext({ viewport: { width, height }, timezoneId: 'Europe/Amsterdam', locale: 'nl-NL' })).newPage();
    const snap = async (name) => { if (process.env.SHOTS) await guest.screenshot({ path: `${process.env.SHOTS}/session-${name}-${size}.png` }); };
    const fits = async (name) => assert.ok(await guest.evaluate(() => {
      const modal = document.querySelector('.pp-modal');
      return document.documentElement.scrollWidth <= innerWidth && (!modal || modal.scrollHeight <= modal.clientHeight + 1);
    }), `${name} fits on ${size}`);
    /** Moves the chosen session into the past, as if the viewer comes back later. */
    const startedAgo = async (seconds) => {
      await guest.evaluate((ago) => {
        const key = 'prestige:registered:session';
        localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)), startsAt: new Date(Date.now() - ago * 1000).toISOString() }));
      }, seconds);
      await guest.reload();
    };
    await guest.goto(`${base}/v/session`);
    const picker = guest.getByLabel('Kies een tijd');
    await picker.waitFor();
    assert.ok(await picker.locator('option').count() >= 14, 'a week of sessions');
    await snap('register');
    await fits('the form');
    await picker.selectOption({ index: 2 });
    const chosen = Number(await picker.inputValue());
    await guest.getByRole('textbox', { name: 'Naam' }).fill('Guest');
    await guest.getByRole('textbox', { name: 'E-mailadres' }).fill(`session-${size}@example.com`);
    await guest.keyboard.press('Enter');
    await guest.getByRole('timer').waitFor();
    await snap('countdown');
    await fits('the countdown');
    assert.equal(Date.parse((await read('/api/emails')).find((item) => item.email === `session-${size}@example.com`).starts_at), chosen);

    await startedAgo(5);
    await guest.getByRole('button', { name: 'Doe mee' }).click();
    await guest.waitForFunction(() => document.querySelector('video')?.currentTime > 5, null, { timeout: 20000 });
    await guest.locator('.pp').press('k');
    await guest.locator('.pp').press('l');
    await guest.locator('.pp-surface').click();
    await guest.waitForTimeout(1500);
    const state = await guest.evaluate(() => ({ time: document.querySelector('video').currentTime, paused: document.querySelector('video').paused, start: Date.parse(JSON.parse(localStorage.getItem('prestige:registered:session')).startsAt), now: Date.now() }));
    assert.equal(state.paused, false, 'a session cannot be paused');
    assert.ok(Math.abs((state.now - state.start) / 1000 - state.time) < 4.5, `runs along with the clock: ${JSON.stringify(state)}`);
    await guest.getByText('Opgenomen training').waitFor();
    await guest.locator('.pp').hover();
    await snap('live');
    await fits('the session');

    await startedAgo(3600);
    await guest.getByText('Deze sessie is voorbij').waitFor({ timeout: 15000 });
    await snap('over');
    await fits('the end');
    await guest.getByRole('button', { name: 'Bekijk de opname' }).click();
    await guest.waitForFunction(() => { const { currentTime, paused } = document.querySelector('video'); return !paused && currentTime > 0.5 && currentTime < 10; }, null, { timeout: 20000 });
    await guest.close();
  }
  console.log('ok     webinar: choosing a session, watching along with the clock, and the end');

  await fetch(`${base}/api/settings`, { method: 'PUT', headers: admin, body: JSON.stringify({ sites: [], defaultStyle: null, language: 'en', mail: { name: 'School', address: 'hello@school.example.com', replyTo: '' } }) });
  const pdf = await (await fetch(`${base}/api/files?name=checklist.pdf`, { method: 'POST', headers: { ...admin, 'Content-Type': 'application/pdf' }, body: '%PDF-1.7' })).json();
  const selling = {
    ...webinar, mails: { confirm: { enabled: true } },
    options: {
      webinar: { headline: 'How to build your first AI agent', text: 'A free training of 45 minutes.', startsAt: new Date(Date.now() + 3 * 86_400_000).toISOString() },
      giveaway: { enabled: true, headline: 'The agent checklist', text: 'Twelve points to check before you start.', link: pdf.url },
      stickyOffer: { ...webinar.options.stickyOffer, at: '0:01' },
      upsell: { enabled: true, headline: 'Add an hour of coaching', text: 'We look at your agent together.', link: '#upsell' },
    },
  };
  const publish = (config) => fetch(`${base}/api/media/selling`, { method: 'PUT', headers: admin, body: JSON.stringify({ title: 'Your first AI agent', published: true, config }) });
  await publish(selling);
  for (const [size, width, height] of [['wide', 1200, 1000], ['phone', 390, 844]]) {
    const guest = await (await browser.newContext({ viewport: { width, height }, timezoneId: 'Europe/Amsterdam', locale: 'en-GB' })).newPage();
    const snap = async (view, name) => { if (process.env.SHOTS) await view.screenshot({ path: `${process.env.SHOTS}/selling-${name}-${size}.png` }); };
    const fits = async (view, name) => assert.ok(await view.evaluate(() => {
      const modal = document.querySelector('.pp-modal');
      return document.documentElement.scrollWidth <= innerWidth && (!modal || modal.scrollHeight <= modal.clientHeight + 1);
    }), `${name} fits on ${size}`);
    await publish(selling);
    await guest.goto(`${base}/v/selling`);
    await guest.getByText('Free with your registration: The agent checklist').waitFor();
    await snap(guest, 'register');
    await fits(guest, 'the form');
    await guest.getByRole('textbox', { name: 'Name' }).fill('Guest');
    await guest.getByRole('textbox', { name: 'Email address' }).fill(`selling-${size}@example.com`);
    await guest.keyboard.press('Enter');
    await guest.getByRole('timer').waitFor();
    const before = await guest.locator('.pp-moment').innerText();
    await guest.getByLabel('Time zone').selectOption('America/New_York');
    assert.notEqual(await guest.locator('.pp-moment').innerText(), before, 'the time follows the chosen time zone');
    await guest.getByRole('link', { name: 'Download it' }).waitFor();
    await snap(guest, 'countdown');
    await fits(guest, 'the countdown');
    await guest.close();

    const mail = (await (await fetch(`${base}/test/outbox`)).json()).find((item) => item.to === `selling-${size}@example.com`);
    const inbox = await (await browser.newContext({ viewport: { width, height } })).newPage();
    await inbox.setContent(mail.html);
    await snap(inbox, 'mail');
    await fits(inbox, 'the email');
    // The session starts now, and the button in the email opens it on another device.
    await publish({ ...selling, options: { ...selling.options, webinar: { ...selling.options.webinar, startsAt: '' } } });
    await inbox.getByRole('link', { name: 'Go to the webinar' }).click();
    await inbox.locator('.pp-start').click();
    assert.equal(new URL(inbox.url()).search, '', 'the personal part is gone from the address');
    await inbox.getByRole('link', { name: 'See the course' }).waitFor({ timeout: 25000 });
    await snap(inbox, 'offer');
    await inbox.getByRole('link', { name: 'See the course' }).evaluate((link) => { link.removeAttribute('target'); });
    await inbox.getByRole('link', { name: 'See the course' }).click();
    await inbox.getByText('Add an hour of coaching').waitFor();
    assert.equal(await inbox.getByText('Join the course').count(), 0, 'the upsell takes the place of the offer');
    await inbox.waitForTimeout(400);
    await snap(inbox, 'upsell');
    await fits(inbox, 'the upsell');
    await inbox.getByRole('button', { name: 'No thanks' }).click();
    await inbox.getByText('Join the course').waitFor();
    await inbox.goto(mail.text.match(/http\S+\/stop\/\w+/)[0]);
    await snap(inbox, 'stop');
    await inbox.getByRole('button', { name: 'Stop the emails' }).click();
    await inbox.getByText('You will get no more emails about this webinar.').waitFor();
    await inbox.close();
  }
  console.log('ok     webinar: time zone, giveaway, email with a personal link, offer and upsell');

  await page.route(`${base}/plain.html`, (route) => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><script type="module" src="/prestige-player.js"></script>
      <prestige-player src="${config.src}" title="Without React" preset="course"></prestige-player><a href="#" data-prestige-seek="0:10">0:10</a>`,
  }));
  await page.goto(`${base}/plain.html`);
  await page.getByRole('link', { name: '0:10' }).click();
  await page.waitForFunction(() => document.querySelector('video')?.currentTime > 10, null, { timeout: 20000 });
  await page.locator('prestige-player .pp').press('?');
  await page.waitForFunction(() => document.activeElement?.matches('.pp-shortcuts .pp-dismiss'));
  await page.keyboard.press('Escape');
  await page.locator('.pp-shortcuts').waitFor({ state: 'detached' });
  await page.evaluate(() => document.querySelector('prestige-player').remove());
  assert.equal(await page.locator('video').count(), 0);
  console.log('ok     plain HTML without React');

  const extra = { preset: { behavior: { savePosition: true, focusMode: true } }, overlays: [{ id: 'a', text: 'Offer: free today', from: 0, to: 60 }] };
  await page.route(`${base}/preview.html`, (route) => route.fulfill({
    contentType: 'text/html',
    body: `<!doctype html><script type="module" src="/prestige-player.js"></script>
      <prestige-player src="${config.src}" muted-preview config='${JSON.stringify(extra)}'></prestige-player><div style="height:3000px"></div>`,
  }));
  const playing = (minimum) => page.waitForFunction((time) => document.querySelector('video')?.currentTime > time, minimum, { timeout: 20000 });
  await page.goto(`${base}/preview.html`);
  await playing(1);
  assert.equal(await page.evaluate(() => document.querySelector('video').muted), true);
  await page.getByText('Click for sound').waitFor();
  await page.locator('.pp-surface').click();
  await page.waitForFunction(() => { const video = document.querySelector('video'); return !video.muted && !video.paused; });
  await page.getByText('Offer: free today').waitFor();
  await playing(5);
  await page.mouse.wheel(0, 2500);
  await page.waitForFunction(() => document.querySelector('video').paused, null, { timeout: 5000 });
  await page.reload();
  await playing(0.5);
  await page.locator('.pp-surface').click();
  await playing(4.5);
  console.log('ok     muted preview, timed overlay, focus mode and resuming');
} catch (error) {
  failed = true;
  console.log(`FAIL   ${error.message}\n${log()}`);
}
await browser.close();
stop();
process.exit(failed ? 1 : 0);
