import { isTimeZone, ownTimeZone } from './schedule';
import type { Registration, ViewReport } from './types';

export interface Preferences {
  volume?: number;
  muted?: boolean;
  rate?: number;
  captionLang?: string | null;
}

/** Where the player remembers things. Reading has to be immediate, so an app fills a copy in memory first. */
export interface Store {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

let ownStore: Store | null = null;
const store = (): Store => ownStore ?? window.localStorage;

/** Replaces localStorage, which does not exist in an app. */
export function setStore(replacement: Store): void {
  ownStore = replacement;
}

// Storage can be refused (private mode, blocked cookies). The player then works on without remembering.
function read(key: string): unknown {
  try {
    const raw = store().getItem(`prestige:${key}`);
    return raw === null ? null : JSON.parse(raw);
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    if (value === null) store().removeItem(`prestige:${key}`);
    else store().setItem(`prestige:${key}`, JSON.stringify(value));
  } catch {
    return;
  }
}

export function loadPosition(videoId: string): number {
  const value = read(`position:${videoId}`);
  return typeof value === 'number' && value > 0 ? value : 0;
}

export const savePosition = (videoId: string, time: number | null) => write(`position:${videoId}`, time);

/** How far someone really watched, for videos that do not allow skipping ahead. */
export function loadReached(videoId: string): number {
  const value = read(`reached:${videoId}`);
  return typeof value === 'number' && value > 0 ? value : 0;
}

export const saveReached = (videoId: string, time: number) => write(`reached:${videoId}`, time);

export function loadRegistration(videoId: string): Registration | null {
  const value = read(`registered:${videoId}`);
  if (typeof value !== 'object' || value === null) return null;
  const { email, name, startsAt, timeZone } = value as Record<string, unknown>;
  if (typeof email !== 'string' || !email) return null;
  return { email, ...(typeof name === 'string' && name && { name }), ...(typeof startsAt === 'string' && startsAt && { startsAt }), ...(typeof timeZone === 'string' && timeZone && { timeZone }) };
}

export const saveRegistration = (videoId: string, registration: Registration | null) => write(`registered:${videoId}`, registration);

/** Time zone someone chose, for every webinar on this site. Null: that of the device. */
export function loadTimeZone(): string | null {
  const value = read('time-zone');
  return typeof value === 'string' && isTimeZone(value) ? value : null;
}

export const saveTimeZone = (timeZone: string) => write('time-zone', timeZone === ownTimeZone() ? null : timeZone);

export function loadPreferences(): Preferences {
  const value = read('preferences');
  if (typeof value !== 'object' || value === null) return {};
  const raw = value as Record<string, unknown>;
  return {
    ...(typeof raw.volume === 'number' && raw.volume >= 0 && raw.volume <= 1 && { volume: raw.volume }),
    ...(typeof raw.muted === 'boolean' && { muted: raw.muted }),
    ...(typeof raw.rate === 'number' && raw.rate >= 0.25 && raw.rate <= 4 && { rate: raw.rate }),
    ...((typeof raw.captionLang === 'string' || raw.captionLang === null) && { captionLang: raw.captionLang }),
  };
}

export const savePreferences = (changes: Preferences) => write('preferences', { ...loadPreferences(), ...changes });

/** Anyone who already left an email address will not see the form again on this site. */
export const hasGivenEmail = () => read('email-given') === true;
export const rememberEmailGiven = () => write('email-given', true);
export const forgetEmailGiven = () => write('email-given', null);

/** A view report that has not arrived yet, in an app that was without internet. */
export interface Unsent {
  url: string;
  report: ViewReport;
}

export function loadOutbox(): Unsent[] {
  const value = read('outbox');
  return Array.isArray(value) ? (value as Unsent[]) : [];
}

export const saveOutbox = (unsent: Unsent[]) => write('outbox', unsent.length > 0 ? unsent : null);
