import { createContext, useContext, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import type { PlayerController, PlayerState } from '../core/controller';
import type { AnalyticsAdapter, MediaItem, PresetConfig, PresetInput, Viewer } from '../core/types';
import { dutch, type Labels } from './labels';

export interface PrestigeSettings {
  /** Mediabibliotheek: video's op id. Wijzig een video hier en hij wijzigt overal. */
  media: Record<string, MediaItem>;
  /** Eigen presets op naam. Een naam die ook ingebouwd is, vervangt de ingebouwde. */
  presets: Record<string, PresetInput>;
  /** Instellingen voor elke speler, zoals logo en merkkleur. De preset van een video gaat voor. */
  defaults: PresetInput;
  labels: Labels;
  viewer?: Viewer;
  analytics: AnalyticsAdapter[];
  onEmail?: (email: string, videoId: string) => Promise<void> | void;
}

const EMPTY: PrestigeSettings = { media: {}, presets: {}, defaults: {}, labels: dutch, analytics: [] };
const SettingsContext = createContext<PrestigeSettings>(EMPTY);

export function PrestigeProvider({ children, media, presets, defaults, labels, viewer, analytics, onEmail }: Partial<PrestigeSettings> & { children: ReactNode }) {
  const settings = useMemo<PrestigeSettings>(() => ({
    media: media ?? EMPTY.media,
    presets: presets ?? EMPTY.presets,
    defaults: defaults ?? EMPTY.defaults,
    labels: labels ?? EMPTY.labels,
    analytics: analytics ?? EMPTY.analytics,
    ...(viewer && { viewer }),
    ...(onEmail && { onEmail }),
  }), [media, presets, defaults, labels, viewer, analytics, onEmail]);
  return <SettingsContext.Provider value={settings}>{children}</SettingsContext.Provider>;
}

export const usePrestigeSettings = () => useContext(SettingsContext);

export interface PlayerContextValue {
  controller: PlayerController;
  config: PresetConfig;
  labels: Labels;
}

export const PlayerContext = createContext<PlayerContextValue | null>(null);

export function usePlayer(): PlayerContextValue {
  const value = useContext(PlayerContext);
  if (!value) throw new Error('usePlayer werkt alleen binnen een PrestigePlayer.');
  return value;
}

/** Leest een deel van de spelerstand. Geef losse waarden terug, zodat alleen echte wijzigingen opnieuw tekenen. */
export function usePlayerState<T>(select: (state: PlayerState) => T): T {
  const { controller } = usePlayer();
  const read = () => select(controller.getState());
  return useSyncExternalStore(controller.subscribe, read, read);
}
