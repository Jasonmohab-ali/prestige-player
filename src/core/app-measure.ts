import { measure, META_EVENTS, titleOf, type MeasureOptions } from './measure';
import type { AnalyticsAdapter } from './types';

/** Sends one event. Gives the job to the analytics package that your app already uses. */
export type LogEvent = (name: string, parameters: Record<string, string | number>) => unknown;

/** Failing to send must never disturb viewing, and an app package fails later, in a promise. */
function deliver(log: LogEvent, name: string, parameters: Record<string, string | number>): true {
  Promise.resolve(log(name, parameters)).catch((error: unknown) => console.warn('Prestige Player:', error));
  return true;
}

/**
 * Viewing behavior in Google Analytics for apps, with the same names as on a website.
 * `log` is the logEvent of your Firebase package. Email addresses, links and error texts are never passed on.
 */
export function firebaseAnalytics(log: LogEvent, options: MeasureOptions = {}): AnalyticsAdapter {
  return measure(options, ({ name, percent, milestone, action }, event) => deliver(log, name, {
    ...options.parameters,
    video_provider: 'Prestige Player',
    video_title: titleOf(event),
    video_duration: Math.round(event.duration),
    video_current_time: Math.round(event.time),
    video_percent: percent,
    ...(milestone && { video_milestone: milestone }),
    ...(action && { action_type: action }),
  }));
}

/** Registrations, downloads, clicks on an offer and the start and end of a video as Meta app events. Not which part someone watched. */
export function metaAppEvents(log: LogEvent, options: Omit<MeasureOptions, 'parameters'> = {}): AnalyticsAdapter {
  return measure(options, (measured, event) => {
    const target = META_EVENTS[measured.name];
    if (!target) return false;
    return deliver(log, target.event, measured.action ? { content_category: measured.action, content_name: titleOf(event) } : { content_category: 'video' });
  });
}
