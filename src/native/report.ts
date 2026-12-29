import { AppState } from 'react-native';
import { loadOutbox, saveOutbox, type Unsent } from '../core/storage';
import type { AnalyticsAdapter, ViewReport } from '../core/types';
import { loadStorage } from './storage';

/** More than anyone watches without internet; the oldest go first. */
const LIMIT = 100;
const sending = new Set<string>();

function remove({ report }: Unsent): void {
  // A newer report about the same viewing may have come in meanwhile.
  saveOutbox(loadOutbox().filter((item) => item.report.sessionId !== report.sessionId || item.report.secondsWatched > report.secondsWatched));
}

async function send(unsent: Unsent, headers: Record<string, string> | undefined): Promise<void> {
  const { url, report } = unsent;
  if (sending.has(report.sessionId)) return;
  sending.add(report.sessionId);
  try {
    const response = await fetch(url, { method: 'POST', headers: { ...headers, 'Content-Type': 'text/plain' }, body: JSON.stringify(report) });
    // A report the server refuses will not get better by sending it again. Too many requests or a broken server can pass.
    if (response.ok || (response.status >= 400 && response.status < 500 && response.status !== 429)) remove(unsent);
  } catch {
    // No internet: it stays in the outbox.
  } finally {
    sending.delete(report.sessionId);
  }
}

/** Sends view reports from an app. What does not arrive is kept on the phone and goes along later. */
export function reportFromApp(url: string, headers?: () => Record<string, string> | undefined): AnalyticsAdapter {
  return {
    onReport: (report: ViewReport) => {
      const unsent = { url, report };
      saveOutbox([...loadOutbox().filter((item) => item.report.sessionId !== report.sessionId), unsent].slice(-LIMIT));
      void send(unsent, headers?.());
    },
  };
}

/** Sends what stayed behind, now and every time the app comes back on screen. Returns a function that stops it. */
export function emptyOutbox(url: string, headers?: () => Record<string, string> | undefined): () => void {
  const attempt = () => {
    for (const unsent of loadOutbox()) if (unsent.url === url) void send(unsent, headers?.());
  };
  void loadStorage().then(attempt);
  const listener = AppState.addEventListener('change', (state) => { if (state === 'active') attempt(); });
  return () => listener.remove();
}
