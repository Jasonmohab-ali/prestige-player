import { loadScript } from './load-script';
import type { ProviderFactory } from './types';

interface YouTubePlayer {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  setVolume(volume: number): void;
  mute(): void;
  unMute(): void;
  isMuted(): boolean;
  getVolume(): number;
  setPlaybackRate(rate: number): void;
  getPlaybackRate(): number;
  getCurrentTime(): number;
  getDuration(): number;
  getVideoLoadedFraction(): number;
  destroy(): void;
}

interface YouTubeApi {
  Player: new (element: HTMLElement, options: {
    host: string;
    videoId: string;
    width: string;
    height: string;
    playerVars: Record<string, string | number>;
    events: {
      onReady: () => void;
      onStateChange: (event: { data: number }) => void;
      onPlaybackRateChange: (event: { data: number }) => void;
      onError: (event: { data: number }) => void;
    };
  }) => YouTubePlayer;
}

declare global {
  interface Window {
    YT?: YouTubeApi & { ready?: (callback: () => void) => void };
  }
}

const REFUSED = 'YouTube speelt deze video hier niet af. Meestal staat de eigenaar afspelen op andere websites niet toe.';
const ERRORS: Record<number, string> = {
  100: 'Deze YouTube-video bestaat niet meer of is privé.',
  101: REFUSED,
  150: REFUSED,
};
const State = { ended: 0, playing: 1, paused: 2, buffering: 3 } as const;

async function loadApi(): Promise<YouTubeApi> {
  await loadScript('https://www.youtube.com/iframe_api');
  return new Promise((resolve) => window.YT!.ready!(() => resolve(window.YT!)));
}

export const createYouTube: ProviderFactory = async (container, options) => {
  const { onChange } = options;
  const api = await loadApi();
  const target = document.createElement('div');
  container.append(target);
  container.classList.toggle('pp-crop', options.hideYoutubeUi);
  let timer: number | undefined;

  return new Promise((resolve) => {
    const poll = () => onChange({
      currentTime: player.getCurrentTime(),
      buffered: player.getVideoLoadedFraction() * player.getDuration(),
    });
    const stopPolling = () => { window.clearInterval(timer); timer = undefined; };

    const player = new api.Player(target, {
      host: 'https://www.youtube-nocookie.com',
      videoId: options.source.id,
      width: '100%',
      height: '100%',
      playerVars: {
        controls: 0, disablekb: 1, fs: 0, rel: 0, iv_load_policy: 3, cc_load_policy: 0,
        playsinline: options.playsInline ? 1 : 0,
        start: Math.floor(options.startAt),
        mute: options.muted ? 1 : 0,
        origin: window.location.origin,
      },
      events: {
        onReady: () => {
          player.setVolume(options.volume * 100);
          onChange({ ready: true, duration: player.getDuration(), capabilities: { rate: true, pip: false, quality: false } });
          resolve({
            video: null,
            play: () => player.playVideo(),
            pause: () => player.pauseVideo(),
            seek: (time) => { player.seekTo(time, true); onChange({ currentTime: time }); },
            setVolume: (volume) => { player.setVolume(volume * 100); onChange({ volume }); },
            setMuted: (muted) => { if (muted) player.mute(); else player.unMute(); onChange({ muted }); },
            setRate: (rate) => player.setPlaybackRate(rate),
            setQuality: () => {},
            setNativeCaption: () => {},
            destroy: () => {
              stopPolling();
              player.destroy();
              container.classList.remove('pp-crop');
              container.replaceChildren();
            },
          });
        },
        onStateChange: ({ data }) => {
          stopPolling();
          if (data === State.playing) {
            timer = window.setInterval(poll, 250);
            onChange({ playing: true, buffering: false, ended: false, duration: player.getDuration() });
          } else if (data === State.paused) {
            poll();
            onChange({ playing: false, buffering: false });
          } else if (data === State.buffering) {
            onChange({ buffering: true });
          } else if (data === State.ended) {
            onChange({ playing: false, buffering: false, ended: true, currentTime: player.getDuration() });
          }
        },
        onPlaybackRateChange: ({ data }) => onChange({ rate: data }),
        onError: ({ data }) => onChange({ error: ERRORS[data] ?? 'YouTube kan deze video niet afspelen.', playing: false }),
      },
    });
  });
};
