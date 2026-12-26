import { mergePresets, resolvePreset } from '../src/core/presets';
import type { WebinarConfig } from '../src/core/types';
import { HttpError } from './http';
import { resolveMedia, type MediaRow } from './library';
import type { Env } from './types';

/** The clock of a viewer may run slightly ahead. */
const CLOCK_MARGIN = 60_000;

/** Settings of a webinar, also when they come from its style. Null for any other video. */
export async function readWebinar(env: Env, row: MediaRow): Promise<WebinarConfig | null> {
  const { config } = await resolveMedia(env, row, '');
  const { webinar } = mergePresets(resolvePreset(config.preset), config.options);
  return webinar.enabled ? webinar : null;
}

/** Keeps a locked webinar closed until it starts. */
export async function requireStarted(env: Env, row: MediaRow): Promise<void> {
  const start = Date.parse((await readWebinar(env, row))?.startsAt ?? '');
  if (start > Date.now() + CLOCK_MARGIN) throw new HttpError(403, 'This webinar has not started yet.');
}
