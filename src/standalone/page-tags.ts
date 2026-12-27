import { googleAnalytics, metaPixel } from '../core/measure';
import type { AnalyticsAdapter, Language } from '../core/types';
import { fill, labelsFor } from '../react/labels';

export interface PageTags {
  /** Google Analytics, such as G-XXXXXXXXXX. */
  measurementId: string;
  /** Meta Pixel. */
  pixelId: string;
  /** Address of the privacy statement. */
  privacyUrl: string;
}

export interface Choice {
  statistics: boolean;
  marketing: boolean;
}

type Tags = Window & { dataLayer?: unknown[]; gtag?: (...values: unknown[]) => void; fbq?: Pixel; _fbq?: Pixel };
type Pixel = ((...values: unknown[]) => void) & { callMethod?: (...values: unknown[]) => void; queue: unknown[]; push: unknown; loaded: boolean; version: string };

const KEY = 'prestige:measurement';
const LIFETIME_DAYS = 180;
const NOTHING: Choice = { statistics: false, marketing: false };
/** The only parts of the address that may go along: where a visitor came from. */
const CAMPAIGN = /^(utm_[a-z_]+|gclid|gbraid|wbraid)$/;

function loadChoice(): Choice | null {
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY) ?? 'null') as (Choice & { until: number }) | null;
    return saved && saved.until > Date.now() ? { statistics: saved.statistics === true, marketing: saved.marketing === true } : null;
  } catch {
    return null;
  }
}

function saveChoice(choice: Choice): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ ...choice, until: Date.now() + LIFETIME_DAYS * 86_400_000 }));
  } catch {
    // Without storage the choice only counts for this page.
  }
}

function clearCookies(names: RegExp): void {
  for (const name of document.cookie.split('; ').map((cookie) => cookie.split('=')[0] ?? '')) {
    if (!names.test(name)) continue;
    // Meta sets its cookies on the domain above this one.
    const parts = window.location.hostname.split('.');
    for (const domain of ['', ...parts.map((_, index) => `; Domain=${parts.slice(index).join('.')}`)]) document.cookie = `${name}=; Max-Age=0; Path=/${domain}`;
  }
}

function addScript(src: string): void {
  const script = document.createElement('script');
  script.async = true;
  script.src = src;
  document.head.append(script);
}

export function cleanAddress(address: string): string {
  const url = new URL(address);
  for (const name of [...url.searchParams.keys()]) if (!CAMPAIGN.test(name)) url.searchParams.delete(name);
  return `${url.origin}${url.pathname}${url.search}`;
}

function loadGoogle(id: string): void {
  const tags = window as Tags;
  const layer = (tags.dataLayer ??= []);
  // Google's tag only recognizes the arguments object itself, not an array.
  const gtag = function gtag() { layer.push(arguments); } as (...values: unknown[]) => void;
  tags.gtag = gtag;
  gtag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
  gtag('js', new Date());
  gtag('config', id, {
    allow_google_signals: false, allow_ad_personalization_signals: false, cookie_expires: LIFETIME_DAYS * 86_400,
    page_location: cleanAddress(window.location.href), page_referrer: document.referrer && `${new URL(document.referrer).origin}/`,
  });
  addScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`);
}

function loadMeta(id: string): void {
  const tags = window as Tags;
  const pixel: Pixel = Object.assign((...values: unknown[]) => {
    if (pixel.callMethod) pixel.callMethod(...values);
    else pixel.queue.push(values);
  }, { queue: [] as unknown[], push: undefined as unknown, loaded: true, version: '2.0' });
  pixel.push = pixel;
  tags.fbq = pixel;
  tags._fbq = pixel;
  // Otherwise the pixel reports every click on a button by itself, with its text.
  pixel('set', 'autoConfig', false, id);
  pixel('init', id);
  pixel('track', 'PageView');
  addScript('https://connect.facebook.net/en_US/fbevents.js');
}

/**
 * Measurement on the shareable page of the Worker, which has no website around it that asks for permission.
 * Nothing loads until the visitor agrees. Returns the adapters for the player.
 */
export async function pageTags(tags: PageTags, language?: Language): Promise<AnalyticsAdapter[]> {
  // The admin lives on the same domain. Outside scripts never load in the browser of someone who is signed in there.
  const { signedIn } = await fetch('/api/session').then((response) => response.json() as Promise<{ signedIn: boolean }>).catch(() => ({ signedIn: true }));
  if (signedIn) return [];
  const labels = labelsFor(language);
  const saved = loadChoice();
  let choice = saved ?? NOTHING;
  const loaded = { ...NOTHING };

  const apply = () => {
    if (tags.measurementId && choice.statistics && !loaded.statistics) { loadGoogle(tags.measurementId); loaded.statistics = true; }
    if (tags.pixelId && choice.marketing && !loaded.marketing) { loadMeta(tags.pixelId); loaded.marketing = true; }
  };
  const choose = (next: Choice) => {
    const withdrawn = (loaded.statistics && !next.statistics) || (loaded.marketing && !next.marketing);
    choice = next;
    saveChoice(next);
    if (!next.statistics) clearCookies(/^_ga/);
    if (!next.marketing) clearCookies(/^_fb[pc]$/);
    // A tag that is already running can only be removed with a fresh page.
    if (withdrawn) window.location.reload();
    else apply();
    show(false);
  };

  const element = <K extends keyof HTMLElementTagNameMap>(name: K, text: string, className = '') =>
    Object.assign(document.createElement(name), { textContent: text, className });
  const button = (text: string, onClick: () => void) => {
    const item = element('button', text);
    item.type = 'button';
    item.addEventListener('click', onClick);
    return item;
  };
  const both = Boolean(tags.measurementId && tags.pixelId);
  const ask = document.createElement('section');
  ask.className = 'measure-ask';
  ask.setAttribute('aria-label', labels.measureTitle);
  const text = element('p', `${fill(labels.measureText, { service: [tags.measurementId && 'Google', tags.pixelId && 'Meta'].filter(Boolean).join(labels.and) })} `);
  const link = element('a', labels.measurePrivacy);
  link.href = tags.privacyUrl;
  text.append(link);
  const buttons = element('div', '');
  buttons.append(
    button(labels.measureNo, () => choose(NOTHING)),
    ...(both ? [button(labels.measureStatistics, () => choose({ statistics: true, marketing: false }))] : []),
    button(both ? labels.measureAll : labels.measureYes, () => choose({ statistics: Boolean(tags.measurementId), marketing: Boolean(tags.pixelId) })),
  );
  ask.append(element('h2', labels.measureTitle), text, buttons);
  const again = button(labels.measureChange, () => { show(true); buttons.querySelector('button')?.focus(); });
  again.className = 'measure-again';
  const show = (open: boolean) => { ask.hidden = !open; again.hidden = open; };
  show(saved === null);
  document.body.append(ask, again);
  apply();

  return [
    ...(tags.measurementId ? [googleAnalytics({ sendTo: tags.measurementId, allowed: () => choice.statistics })] : []),
    ...(tags.pixelId ? [metaPixel({ pixelId: tags.pixelId, allowed: () => choice.marketing })] : []),
  ];
}
