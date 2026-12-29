import type { AnalyticsAdapter, Viewer, ViewPlatform } from './types';

/** Message with a player event, from a player page to the app or website around it. */
export const EVENT_MESSAGE = 'prestige-player:event';

/** Message that the page went to or left fullscreen, which on an iPhone only fills the space the app gives it. */
export const FULLSCREEN_MESSAGE = 'prestige-player:fullscreen';

/** What the app hands to a player page it shows. */
export interface AppDetails {
  platform: ViewPlatform;
  viewer?: Viewer;
  /** Go along with every request to the Prestige server, for example to let a member watch. */
  headers?: Record<string, string>;
}

interface AppWindow {
  ReactNativeWebView?: { postMessage(message: string): void; injectedObjectJson?: () => string | undefined };
  Capacitor?: { getPlatform?: () => string };
}

const app = () => window as unknown as AppWindow;
const isPlatform = (value: unknown): value is ViewPlatform => value === 'web' || value === 'ios' || value === 'android';

/** The app puts the details in a piece of script, so they travel without quotes or other signs that mean something there. */
export const packDetails = (details: AppDetails) => ({ prestige: encodeURIComponent(JSON.stringify(details)) });

/** What the app around this page passed on, or null on an ordinary web page. */
export function appDetails(): AppDetails | null {
  try {
    const { prestige } = JSON.parse(app().ReactNativeWebView?.injectedObjectJson?.() ?? '{}') as { prestige?: string };
    const details = prestige ? (JSON.parse(decodeURIComponent(prestige)) as AppDetails) : null;
    return details && isPlatform(details.platform) ? details : null;
  } catch {
    return null;
  }
}

/** On Android the details can arrive just after the page has started. */
export async function waitForApp(): Promise<AppDetails | null> {
  const frame = app().ReactNativeWebView;
  for (let attempt = 0; frame && !frame.injectedObjectJson && attempt < 20; attempt += 1) await new Promise((resolve) => setTimeout(resolve, 50));
  return appDetails();
}

/** Recognizes an app made with React Native or Capacitor. */
export function appPlatform(): ViewPlatform {
  const platform = appDetails()?.platform ?? app().Capacitor?.getPlatform?.();
  return isPlatform(platform) ? platform : 'web';
}

/** Tells the app around this page what happens, without email addresses and links. */
export function forwardToApp(): AnalyticsAdapter {
  return {
    onEvent: ({ detail, ...event }) => {
      app().ReactNativeWebView?.postMessage(JSON.stringify({ type: EVENT_MESSAGE, event: event.type === 'watched' ? { ...event, detail } : event }));
    },
  };
}

export function tellAppFullscreen(on: boolean): void {
  app().ReactNativeWebView?.postMessage(JSON.stringify({ type: FULLSCREEN_MESSAGE, on }));
}

/** Adds the headers of the app to requests to this server. Other addresses never get them. */
export function sendAppHeaders(headers: Record<string, string>): void {
  const send = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const request = new Request(input, init);
    if (new URL(request.url).origin !== window.location.origin) return send(input, init);
    for (const [name, value] of Object.entries(headers)) request.headers.set(name, value);
    return send(request);
  };
}
