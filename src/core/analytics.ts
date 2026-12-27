import type { AnalyticsAdapter, PlayerEvent, ViewReport } from './types';

type Gtag = (command: 'event', name: string, parameters: Record<string, unknown>) => void;

const GA_NAMES: Partial<Record<PlayerEvent['type'], string>> = {
  play: 'video_start',
  milestone: 'video_progress',
  ended: 'video_complete',
  email: 'generate_lead',
  register: 'generate_lead',
  'offer-click': 'video_cta_click',
  'giveaway-click': 'file_download',
  'upsell-click': 'video_cta_click',
  'cta-click': 'video_cta_click',
  'action-click': 'video_action_click',
};

/** Sends viewing behavior to Google Analytics 4. Does not load gtag itself and never sends email addresses. */
export function googleAnalytics(): AnalyticsAdapter {
  const started = new Set<string>();
  return {
    onEvent: (event) => {
      const name = GA_NAMES[event.type];
      const gtag = (window as Window & { gtag?: Gtag }).gtag;
      if (!name || !gtag) return;
      if (event.type === 'play') {
        if (started.has(event.sessionId)) return;
        started.add(event.sessionId);
      }
      gtag('event', name, {
        video_title: event.videoId,
        video_current_time: Math.round(event.time),
        video_duration: Math.round(event.duration),
        video_percent: Math.round(event.percent),
      });
    },
  };
}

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
