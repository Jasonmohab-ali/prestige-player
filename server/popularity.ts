import { mergePresets, resolvePreset, builtInPresets } from '../src/core/presets';
import type { MediaItem } from '../src/core/types';
import type { Env } from './types';

/** With fewer views the graph would show what single people did. */
const ENOUGH_VIEWS = 20;
/** The newest views are enough for the shape, and keep the query small. */
const NEWEST = 1000;
const FRESH = 10 * 60 * 1000;
const PARTS = 100;

const known = new Map<string, { until: number; values: number[] | undefined }>();

function wantsGraph({ preset, options }: MediaItem): boolean {
  const found = typeof preset === 'string' && !builtInPresets[preset] ? undefined : resolvePreset(preset);
  return mergePresets(found, options).behavior.mostWatched;
}

/** How many of the newest viewers watched each percent of the video, for a video that shows this graph. */
export async function readPopularity(env: Env, videoId: string, config: MediaItem): Promise<number[] | undefined> {
  if (config.popularity || !wantsGraph(config)) return config.popularity;
  const earlier = known.get(videoId);
  if (earlier && earlier.until > Date.now()) return earlier.values;
  const { results } = await env.DB.prepare('SELECT buckets FROM views WHERE video_id = ?1 ORDER BY created_at DESC LIMIT ?2').bind(videoId, NEWEST).all<{ buckets: string }>();
  const values = results.length < ENOUGH_VIEWS ? undefined
    : Array.from({ length: PARTS }, (_, index) => results.reduce((sum, row) => sum + (row.buckets[index] === '1' ? 1 : 0), 0));
  known.set(videoId, { until: Date.now() + FRESH, values });
  return values;
}
