import type { AnalyticsAdapter, ViewReport } from './types';

/** Sends view reports to the included Worker or your own address. Use `include` if another domain has to recognize the viewer by a cookie. */
export function reportTo(url: string, credentials: RequestCredentials = 'same-origin'): AnalyticsAdapter {
  return {
    onReport: (report: ViewReport, leaving: boolean) => {
      const body = JSON.stringify(report);
      if (leaving && navigator.sendBeacon?.(url, new Blob([body], { type: 'text/plain' }))) return;
      void fetch(url, { method: 'POST', credentials, headers: { 'Content-Type': 'text/plain' }, body, keepalive: true }).catch(() => {
        // Analytics must never disturb viewing; the next report contains the same data again.
      });
    },
  };
}
