import { defaultTexts, mergePresets, resolvePreset } from '../src/core/presets';
import { hasOwnStart } from '../src/core/schedule';
import type { Language, PresetConfig, WebinarConfig } from '../src/core/types';
import { HttpError } from './http';
import { resolveMedia, type MediaRow } from './library';
import type { Env } from './types';

/** The clock of a viewer may run slightly ahead. */
const CLOCK_MARGIN = 60_000;

/** All settings of a video, also when they come from its style. */
export async function readPreset(env: Env, row: MediaRow): Promise<{ preset: PresetConfig; language: Language }> {
  const { config } = await resolveMedia(env, row, '');
  const language = config.language ?? 'en';
  return { preset: mergePresets(defaultTexts(language), resolvePreset(config.preset), config.options), language };
}

/** Settings of a webinar. Null for any other video. */
export async function readWebinar(env: Env, row: MediaRow): Promise<WebinarConfig | null> {
  const { webinar } = (await readPreset(env, row)).preset;
  return webinar.enabled ? webinar : null;
}

const isoDate = (value: string | null | undefined): string | null => {
  const time = Date.parse(value ?? '');
  return Number.isNaN(time) ? null : new Date(time).toISOString();
};

/** Start of someone's session. With one date for everybody that is always the current date, also when it moved after registering. */
export const sessionStartOf = (webinar: WebinarConfig, registered: string | null): string | null => isoDate(hasOwnStart(webinar) ? registered : webinar.startsAt);

/** Furthest a session can be booked ahead. */
const LONGEST_AHEAD = 400 * 86_400_000;

/** Start of the session someone registered for. What the browser sends only counts when viewers have a start of their own. */
export function registeredStart(webinar: WebinarConfig, sent: unknown): string | null {
  if (!hasOwnStart(webinar)) return webinar.startsAt || null;
  const time = typeof sent === 'string' ? Date.parse(sent) : NaN;
  const distance = time - Date.now();
  return distance > -86_400_000 && distance < LONGEST_AHEAD ? new Date(time).toISOString() : null;
}

/** Keeps a locked webinar with one date closed until it starts. With a choice of times there is always a session going on for someone. */
export async function requireStarted(env: Env, row: MediaRow): Promise<void> {
  const webinar = await readWebinar(env, row);
  const start = webinar?.schedule === 'date' ? Date.parse(webinar.startsAt ?? '') : NaN;
  if (start > Date.now() + CLOCK_MARGIN) throw new HttpError(403, 'This webinar has not started yet.');
}
