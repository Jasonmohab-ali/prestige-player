import type { AnalyticsAdapter, PlayerEvent, ViewReport } from './types';

type Gtag = (command: 'event', name: string, parameters: Record<string, unknown>) => void;

const GA_NAMES: Partial<Record<PlayerEvent['type'], string>> = {
  play: 'video_start',
  milestone: 'video_progress',
  ended: 'video_complete',
  email: 'generate_lead',
  'cta-click': 'video_cta_click',
  'action-click': 'video_action_click',
};

/** Stuurt kijkgedrag naar Google Analytics 4. Laadt gtag niet zelf en stuurt nooit e-mailadressen. */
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

/** Stuurt kijkrapporten naar de meegeleverde Worker of een eigen adres. */
export function reportTo(url: string): AnalyticsAdapter {
  return {
    onReport: (report: ViewReport, leaving: boolean) => {
      const body = JSON.stringify(report);
      if (leaving && navigator.sendBeacon?.(url, new Blob([body], { type: 'text/plain' }))) return;
      void fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body, keepalive: true }).catch(() => {
        // Statistiek mag het kijken nooit storen; het volgende rapport bevat dezelfde gegevens opnieuw.
      });
    },
  };
}
