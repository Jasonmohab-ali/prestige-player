import type { MediaState, Performance, VideoSource } from '../types';

export interface ProviderOptions {
  source: VideoSource;
  token?: string;
  startAt: number;
  muted: boolean;
  volume: number;
  playsInline: boolean;
  performance: Performance;
  hideYoutubeUi: boolean;
  title: string;
  onChange: (changes: Partial<MediaState>) => void;
}

export interface Provider {
  play(): Promise<void> | void;
  pause(): void;
  seek(time: number): void;
  setVolume(volume: number): void;
  setMuted(muted: boolean): void;
  setRate(rate: number): void;
  setQuality(id: number): void;
  /** Kiest een ondertiteling die in de video zelf zit. De tekst komt binnen via onCueText. */
  setNativeCaption(id: string | null): void;
  /** Alleen bij eigen video's; YouTube, Vimeo en Loom geven dit element niet prijs. */
  readonly video: HTMLVideoElement | null;
  destroy(): void;
}

export type ProviderFactory = (container: HTMLElement, options: ProviderOptions) => Promise<Provider>;
