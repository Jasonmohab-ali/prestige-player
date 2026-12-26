import { loadScript } from './load-script';
import type { ProviderFactory } from './types';

interface VimeoPlayer {
  ready(): Promise<void>;
  play(): Promise<void>;
  pause(): Promise<void>;
  setCurrentTime(seconds: number): Promise<number>;
  setVolume(volume: number): Promise<number>;
  setMuted(muted: boolean): Promise<boolean>;
  setPlaybackRate(rate: number): Promise<number>;
  getDuration(): Promise<number>;
  on(event: string, handler: (data: { seconds: number; duration: number; percent: number; playbackRate: number; message?: string }) => void): void;
  destroy(): Promise<void>;
}

declare global {
  interface Window {
    Vimeo?: { Player: new (element: HTMLElement, options: Record<string, string | number | boolean>) => VimeoPlayer };
  }
}

export const createVimeo: ProviderFactory = async (container, options) => {
  const { source, onChange } = options;
  await loadScript('https://player.vimeo.com/api/player.js');
  const target = document.createElement('div');
  target.className = 'pp-frame';
  container.append(target);

  const player = new window.Vimeo!.Player(target, {
    url: `https://vimeo.com/${source.id}${source.hash ? `/${source.hash}` : ''}`,
    controls: false, title: false, byline: false, portrait: false, keyboard: false, dnt: true,
    playsinline: options.playsInline, muted: options.muted, autopause: false,
  });
  player.on('play', () => onChange({ playing: true, ended: false }));
  player.on('playing', () => onChange({ playing: true, buffering: false, ended: false }));
  player.on('pause', () => onChange({ playing: false, buffering: false }));
  player.on('ended', ({ duration }) => onChange({ playing: false, ended: true, currentTime: duration }));
  player.on('timeupdate', ({ seconds, duration }) => onChange({ currentTime: seconds, duration }));
  player.on('progress', ({ percent, duration }) => onChange({ buffered: percent * duration }));
  player.on('bufferstart', () => onChange({ buffering: true }));
  player.on('bufferend', () => onChange({ buffering: false }));
  player.on('playbackratechange', ({ playbackRate }) => onChange({ rate: playbackRate }));
  await player.ready();
  onChange({ ready: true, duration: await player.getDuration(), capabilities: { rate: true, pip: false, quality: false } });
  if (options.startAt > 0) await player.setCurrentTime(options.startAt);
  if (!options.muted) await player.setVolume(options.volume);

  return {
    video: null,
    play: () => player.play(),
    pause: () => void player.pause(),
    seek: (time) => { onChange({ currentTime: time }); void player.setCurrentTime(time); },
    setVolume: (volume) => { onChange({ volume }); void player.setVolume(volume); },
    setMuted: (muted) => { onChange({ muted }); void player.setMuted(muted); },
    setRate: (rate) => {
      // De eigenaar van de video kan snelheid aanpassen uitzetten; dan verdwijnt de knop.
      player.setPlaybackRate(rate).catch(() => onChange({ rate: 1, capabilities: { rate: false, pip: false, quality: false } }));
    },
    setQuality: () => {},
    setNativeCaption: () => {},
    destroy: () => { void player.destroy(); container.replaceChildren(); },
  };
};
