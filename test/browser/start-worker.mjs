import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const wrangler = 'node_modules/.bin/wrangler';
export const VIDEO = 'https://customer-m033z5x00ks6nunl.cloudflarestream.com/b236bde30eb07b9d01318940e5fc3eda/manifest/video.m3u8';

/** Starts the Worker with an empty database and the password "local". */
export async function startWorker(port) {
  const base = `http://localhost:${port}`;
  const state = mkdtempSync(join(tmpdir(), 'prestige-'));
  execFileSync(wrangler, ['d1', 'migrations', 'apply', 'prestige-player', '--local', '--persist-to', state], { stdio: 'pipe', env: { ...process.env, CI: '1' } });
  const server = spawn(wrangler, ['dev', 'test/browser/local-worker.ts', '--port', String(port), '--persist-to', state, '--var', 'ADMIN_TOKEN:local'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  for (const stream of [server.stdout, server.stderr]) stream.on('data', (chunk) => { output += chunk; });
  const stop = () => {
    server.kill('SIGTERM');
    rmSync(state, { recursive: true, force: true });
  };
  for (let attempt = 0; ; attempt += 1) {
    if (await fetch(`${base}/api/session`).then((response) => response.ok, () => false)) break;
    if (attempt === 80) {
      stop();
      assert.fail(`Worker does not start\n${output.slice(-1500)}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return { base, stop, log: () => output.slice(-1500) };
}
