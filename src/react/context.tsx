import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import type { PlayerController, PlayerState } from '../core/controller';
import type { AnalyticsAdapter, Language, MediaItem, PresetConfig, PresetInput, Viewer } from '../core/types';
import { labelsFor, type Labels } from './labels';
import type { OnEmail } from './Overlays';

export interface PrestigeSettings {
  /** Media library: videos by id. Change a video here and it changes everywhere. */
  media: Record<string, MediaItem>;
  /** Own presets by name. A name that is also built in replaces the built-in one. */
  presets: Record<string, PresetInput>;
  /** Settings for every player, such as logo and brand color. A video's own preset takes priority. */
  defaults: PresetInput;
  /** Own texts for every player. Without it a player uses the texts of its language. */
  labels?: Labels;
  viewer?: Viewer;
  analytics: AnalyticsAdapter[];
  onEmail?: OnEmail;
}

const EMPTY: PrestigeSettings = { media: {}, presets: {}, defaults: {}, analytics: [] };
const SettingsContext = createContext<PrestigeSettings>(EMPTY);

export function PrestigeProvider({ children, media, presets, defaults, labels, viewer, analytics, onEmail }: Partial<PrestigeSettings> & { children: ReactNode }) {
  const settings = useMemo<PrestigeSettings>(() => ({
    media: media ?? EMPTY.media,
    presets: presets ?? EMPTY.presets,
    defaults: defaults ?? EMPTY.defaults,
    analytics: analytics ?? EMPTY.analytics,
    ...(labels && { labels }),
    ...(viewer && { viewer }),
    ...(onEmail && { onEmail }),
  }), [media, presets, defaults, labels, viewer, analytics, onEmail]);
  return <SettingsContext.Provider value={settings}>{children}</SettingsContext.Provider>;
}

export const usePrestigeSettings = () => useContext(SettingsContext);

export const useLabels = (language?: Language): Labels => usePrestigeSettings().labels ?? labelsFor(language);

export interface PlayerContextValue {
  controller: PlayerController;
  config: PresetConfig;
  labels: Labels;
  /** Time zone in which the viewer sees the times of a webinar. */
  timeZone: string;
  setTimeZone: (timeZone: string) => void;
  /** Whether this viewer has clicked the offer, during this visit. */
  tookOffer: boolean;
  onTakeOffer: () => void;
}

export const PlayerContext = createContext<PlayerContextValue | null>(null);

export function usePlayer(): PlayerContextValue {
  const value = useContext(PlayerContext);
  if (!value) throw new Error('usePlayer only works inside a PrestigePlayer.');
  return value;
}

/** Reads part of the player state. Return plain values, so only real changes redraw. */
export function usePlayerState<T>(select: (state: PlayerState) => T): T {
  const { controller } = usePlayer();
  const read = () => select(controller.getState());
  return useSyncExternalStore(controller.subscribe, read, read);
}
