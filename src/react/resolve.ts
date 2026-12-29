import { defaultTexts, mergePresets, resolvePreset } from '../core/presets';
import { parseSource } from '../core/source';
import type { MediaItem, PresetConfig, VideoSource } from '../core/types';
import type { PrestigeSettings } from './context';

export interface Resolved<Props> {
  props: Props;
  source: VideoSource;
  config: PresetConfig;
}

/** Puts the props, the media library and the presets together. A text says what is missing. */
export function resolveProps<Props extends Partial<MediaItem> & { mediaId?: string }>(props: Props, settings: PrestigeSettings): Resolved<Props> | string {
  const media = props.mediaId ? settings.media[props.mediaId] : undefined;
  if (props.mediaId && !media && !props.src) return `Video "${props.mediaId}" is not in the media library.`;
  const given = Object.fromEntries(Object.entries(props).filter(([, value]) => value !== undefined)) as Props;
  const merged: Props = { ...media, ...given };
  if (!merged.src) return 'Provide a src or mediaId.';
  try {
    const preset = resolvePreset(merged.preset ?? 'default', settings.presets);
    return { props: merged, source: parseSource(merged.src), config: mergePresets(defaultTexts(merged.language), settings.defaults, preset, merged.options) };
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

/** Reads "16:9" or "16/9". */
export function parseRatio(aspectRatio: string | undefined): [width: number, height: number] | null {
  const match = aspectRatio?.match(/^\s*(\d+(?:\.\d+)?)\s*[:/]\s*(\d+(?:\.\d+)?)\s*$/);
  return match && Number(match[1]) > 0 && Number(match[2]) > 0 ? [Number(match[1]), Number(match[2])] : null;
}
