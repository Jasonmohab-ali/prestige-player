import type { AnalyticsAdapter, Language, PlayerEvent } from './types';

/**
 * Measurement in tools your page already uses. Nothing here loads a tag or asks for permission: that stays with your website,
 * so nothing is measured until your own cookie banner has allowed the tag. Email addresses, links and error texts are never passed on.
 */
export interface MeasureOptions {
  /** Asked before every event. Use it when the tag is on the page before the visitor has agreed. */
  allowed?: () => boolean;
  /** Language of the values in your reports, such as "End". Follows the language of the page by default. */
  language?: Language;
  /** Added to every event, for example { content_group: 'Academy' }. Not used for the Meta Pixel. */
  parameters?: Record<string, string>;
}

type Gtag = (command: 'event', name: string, parameters: Record<string, unknown>) => void;
type Fbq = (command: string, ...values: unknown[]) => void;
type Tags = Window & { gtag?: Gtag; fbq?: Fbq } & Record<string, unknown>;

/** Google Analytics cuts off longer values. */
const MAX_TEXT = 100;
/** A video counts as finished from this much really watched, so skipping to the end does not. */
const COMPLETE_PERCENT = 90;

const TEXTS = {
  en: { start: 'Start', end: 'End', webinar: 'webinar', email: 'email form', giveaway: 'giveaway', offer: 'offer', upsell: 'upsell', cta: 'call to action', button: 'button below the video' },
  nl: { start: 'Start', end: 'Einde', webinar: 'webinar', email: 'e-mailformulier', giveaway: 'weggever', offer: 'aanbod', upsell: 'upsell', cta: 'oproep', button: 'knop onder de video' },
};

interface Action {
  name: 'generate_lead' | 'resource_download' | 'video_cta_click' | 'video_action_click';
  text: Exclude<keyof typeof TEXTS['en'], 'start' | 'end'>;
}

const ACTIONS: Partial<Record<PlayerEvent['type'], Action>> = {
  register: { name: 'generate_lead', text: 'webinar' },
  email: { name: 'generate_lead', text: 'email' },
  'giveaway-click': { name: 'resource_download', text: 'giveaway' },
  'offer-click': { name: 'video_cta_click', text: 'offer' },
  'upsell-click': { name: 'video_cta_click', text: 'upsell' },
  'cta-click': { name: 'video_cta_click', text: 'cta' },
  'action-click': { name: 'video_action_click', text: 'button' },
};

export interface Measured {
  name: Action['name'] | 'video_start' | 'video_progress' | 'video_complete' | 'video_error';
  percent: number;
  milestone?: string;
  action?: string;
}

/** An app has no page to follow. */
const pageLanguage = (): Language => (globalThis.document?.documentElement?.lang?.toLowerCase().startsWith('nl') ? 'nl' : 'en');
export const titleOf = (event: PlayerEvent) => (event.title ?? event.videoId).slice(0, MAX_TEXT);

/**
 * Turns player events into the steps you measure: every step of a video once per viewing.
 * `send` returns false while the tag is missing, so a step is not lost when permission comes later.
 */
export function measure({ allowed, language }: MeasureOptions, send: (measured: Measured, event: PlayerEvent) => boolean): AnalyticsAdapter {
  const done = new Set<string>();
  return {
    onEvent: (event) => {
      if (allowed && !allowed()) return;
      const texts = TEXTS[language ?? pageLanguage()];
      const attempt = (measured: Measured) => {
        try {
          return send(measured, event);
        } catch (error) {
          // A broken tag must never disturb viewing.
          console.error('Prestige Player:', error);
          return false;
        }
      };
      const once = (measured: Measured) => {
        const key = `${event.sessionId}|${measured.name}|${measured.percent}`;
        if (!done.has(key) && attempt(measured)) done.add(key);
      };
      const start = () => once({ name: 'video_start', percent: 0, milestone: texts.start });

      const action = ACTIONS[event.type];
      if (action) attempt({ name: action.name, percent: Math.round(event.percent), action: texts[action.text] });
      else if (event.type === 'play') start();
      else if (event.type === 'watched') {
        // Permission may have come after the start.
        start();
        once({ name: 'video_progress', percent: Number(event.detail), milestone: `${event.detail}%` });
      } else if (event.type === 'ended' && event.watchedPercent >= COMPLETE_PERCENT) {
        start();
        once({ name: 'video_complete', percent: 100, milestone: texts.end });
      } else if (event.type === 'error' && event.fatal) once({ name: 'video_error', percent: 0 });
    },
  };
}

/** The same names as Google's own video measurement, so they fill the standard reports. */
const googleParameters = ({ percent, milestone, action }: Measured, event: PlayerEvent, extra: MeasureOptions['parameters']) => ({
  ...extra,
  video_provider: 'Prestige Player',
  video_title: titleOf(event),
  // Without the part after the question mark, which can hold personal data.
  video_url: `${window.location.origin}${window.location.pathname}`,
  video_duration: Math.round(event.duration),
  video_current_time: Math.round(event.time),
  video_percent: percent,
  video_milestone: milestone,
  action_type: action,
  visible: !document.hidden,
});

/** Sends viewing behavior to Google Analytics 4 through the Google tag (gtag.js) on your page. */
export function googleAnalytics({ sendTo, ...options }: MeasureOptions & {
  /** Measurement ID, such as G-XXXXXXXXXX, when the page has more than one destination. */
  sendTo?: string;
} = {}): AnalyticsAdapter {
  return measure(options, (measured, event) => {
    const { gtag } = window as unknown as Tags;
    if (typeof gtag !== 'function') return false;
    const { video_milestone, action_type, ...parameters } = googleParameters(measured, event, options.parameters);
    gtag('event', measured.name, {
      ...parameters, ...(video_milestone && { video_milestone }), ...(action_type && { action_type }), ...(sendTo && { send_to: sendTo }),
    });
    return true;
  });
}

/** Puts viewing behavior in the data layer of Google Tag Manager. You decide there where it goes. */
export function googleTagManager({ dataLayer = 'dataLayer', ...options }: MeasureOptions & {
  /** Name of the data layer, if you changed it. */
  dataLayer?: string;
} = {}): AnalyticsAdapter {
  return measure(options, (measured, event) => {
    const layer = (window as unknown as Tags)[dataLayer];
    if (!Array.isArray(layer)) return false;
    // Tag Manager remembers values. The ones without a value here are sent as undefined, so an older one does not stick to this event.
    layer.push({ ...googleParameters(measured, event, options.parameters), event: measured.name });
    return true;
  });
}

/** Meta's own events have a fixed name; the others are custom events. */
export const META_EVENTS: Partial<Record<Measured['name'], { event: string; standard?: true }>> = {
  generate_lead: { event: 'Lead', standard: true },
  resource_download: { event: 'ResourceDownload' },
  video_cta_click: { event: 'OfferClick' },
  video_start: { event: 'VideoStart' },
  video_complete: { event: 'VideoComplete' },
};

/**
 * Sends registrations, downloads, clicks on an offer and the start and end of a video to the Meta Pixel on your page.
 * Meta does not receive which part someone watched, and with the start and end not which video either.
 */
export function metaPixel({ pixelId, ...options }: Omit<MeasureOptions, 'parameters'> & {
  /** Only this pixel, when the page has more than one. */
  pixelId?: string;
} = {}): AnalyticsAdapter {
  return measure(options, (measured, event) => {
    const target = META_EVENTS[measured.name];
    const { fbq } = window as unknown as Tags;
    if (!target || typeof fbq !== 'function') return false;
    const parameters = measured.action ? { content_category: measured.action, content_name: titleOf(event) } : { content_category: 'video' };
    const command = `track${pixelId ? 'Single' : ''}${target.standard ? '' : 'Custom'}`;
    fbq(command, ...(pixelId ? [pixelId] : []), target.event, parameters);
    return true;
  });
}
