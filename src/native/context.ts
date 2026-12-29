import { createContext, useContext, useSyncExternalStore } from 'react';
import type { BaseController, PlayerState } from '../core/base-controller';
import type { PresetConfig } from '../core/types';
import type { Labels } from '../react/labels';
import type { VideoPlace } from './provider';
import type { Look } from './look';

export type AppController = BaseController<VideoPlace>;

export interface AppPlayer {
  controller: AppController;
  config: PresetConfig;
  labels: Labels;
  look: Look;
}

export const AppPlayerContext = createContext<AppPlayer | null>(null);

export function useAppPlayer(): AppPlayer {
  const value = useContext(AppPlayerContext);
  if (!value) throw new Error('useAppPlayer only works inside a PrestigePlayer.');
  return value;
}

/** Reads part of the player state. Return plain values, so only real changes redraw. */
export function useAppPlayerState<T>(select: (state: PlayerState) => T): T {
  const { controller } = useAppPlayer();
  const read = () => select(controller.getState());
  return useSyncExternalStore(controller.subscribe, read, read);
}
