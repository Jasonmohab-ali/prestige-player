import { EVENT_MESSAGE } from './app-frame';
import type { AnalyticsAdapter, PlayerEvent } from './types';

/** For a player in an iframe: tells the page around it what happens. Email addresses, links and other details stay inside. */
export function forwardToPage(): AnalyticsAdapter {
  return {
    onEvent: ({ detail, ...event }) => {
      if (window.parent === window) return;
      // The percentage is the only detail the measurement needs. The page around the player may be on any website.
      window.parent.postMessage({ type: EVENT_MESSAGE, event: event.type === 'watched' ? { ...event, detail } : event }, '*');
    },
  };
}

const TEXT_FIELDS = ['type', 'videoId', 'sessionId'] as const;
const NUMBER_FIELDS = ['time', 'duration', 'percent', 'watchedPercent'] as const;

export function isPlayerEvent(value: unknown): value is PlayerEvent {
  if (typeof value !== 'object' || value === null) return false;
  const event = value as Record<string, unknown>;
  return TEXT_FIELDS.every((field) => typeof event[field] === 'string') && NUMBER_FIELDS.every((field) => Number.isFinite(event[field]))
    && (event.title === undefined || typeof event.title === 'string');
}

/**
 * For the page around an iframe: measures its players with the tags of this page.
 * `server` is the address of your Prestige server; messages from elsewhere are ignored. Returns a function that stops it.
 */
export function measureFrames(server: string, analytics: AnalyticsAdapter[]): () => void {
  const { origin } = new URL(server, window.location.href);
  const receive = ({ origin: sender, data }: MessageEvent<unknown>) => {
    if (sender !== origin || typeof data !== 'object' || data === null) return;
    const { type, event } = data as { type?: unknown; event?: unknown };
    if (type !== EVENT_MESSAGE || !isPlayerEvent(event)) return;
    for (const adapter of analytics) adapter.onEvent?.(event);
  };
  window.addEventListener('message', receive);
  return () => window.removeEventListener('message', receive);
}
