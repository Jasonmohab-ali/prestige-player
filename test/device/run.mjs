// Starts a Prestige server, plays the installed example app on a phone and checks what the admin then knows.
// Usage: node test/device/run.mjs android|ios
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync } from 'node:fs';
import { startWorker, VIDEO } from '../browser/start-worker.mjs';

const PORT = 8799;
const SHOTS = 'test/device/shots';
const platform = process.argv[2];
assert.ok(platform === 'android' || platform === 'ios', 'Name the platform: android or ios.');

const { base, stop, log } = await startWorker(PORT);
const headers = { Authorization: 'Bearer local', 'Content-Type': 'application/json' };
const read = async (path) => (await fetch(base + path, { headers })).json();
let failed = false;
try {
  const saved = await fetch(`${base}/api/media/welcome`, { method: 'PUT', headers, body: JSON.stringify({ title: 'Welcome', published: true, config: { src: VIDEO, options: { behavior: { autoHide: false, onEnd: 'loop' } } } }) });
  assert.equal(saved.status, 200, await saved.text());
  // The emulator reaches the server on this computer through its own localhost.
  if (platform === 'android') {
    execFileSync('adb', ['reverse', `tcp:${PORT}`, `tcp:${PORT}`]);
    // A slow emulator reports that its own home screen hangs, in a window on top of the app. A crash of the app still fails the walk.
    execFileSync('adb', ['shell', 'settings', 'put', 'global', 'hide_error_dialogs', '1']);
    // Android only reads that setting again when the look of the phone changes.
    for (const night of ['yes', 'no']) execFileSync('adb', ['shell', 'cmd', 'uimode', 'night', night]);
  }
  mkdirSync(SHOTS, { recursive: true });
  const walk = spawn('maestro', ['test', '--test-output-dir', SHOTS, 'test/device/flow.yaml'], { stdio: 'inherit' });
  const [status] = await once(walk, 'exit');
  const days = await read('/api/stats/days');
  const videos = await read(`/api/stats?platform=${platform}`);
  console.log(JSON.stringify(days), JSON.stringify(videos.map(({ videoId, views, secondsWatched }) => ({ videoId, views, secondsWatched }))));
  assert.equal(status, 0, 'The walk through the app failed.');
  const [video] = videos;
  assert.equal(video?.views, 2, 'One view in the phone\'s own player and one on the page.');
  assert.ok(video.secondsWatched >= 8, `Only ${video.secondsWatched} seconds reported.`);
  assert.equal(days[0].web, 0, 'A view in the app counts as a website.');
  console.log(`ok     the player plays on ${platform} and the admin knows it was watched there`);
} catch (error) {
  failed = true;
  console.error(error, log());
} finally {
  stop();
}
process.exit(failed ? 1 : 0);
