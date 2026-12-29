import { createVideoPlayer, isPictureInPictureSupported, type VideoPlayer, type VideoTrack } from 'expo-video';
import { Platform } from 'react-native';
import { CONNECTION_LOST, type Provider, type ProviderOptions } from '../core/providers/types';
import { cloudflareBase } from '../core/source';
import type { VideoSource } from '../core/types';

/** The part of the screen that shows the video. */
export interface VideoPlace {
  show(player: VideoPlayer | null): void;
  settings(): VideoSettings;
}

export interface VideoSettings {
  headers?: Record<string, string>;
  /** Picture on the lock screen. */
  artwork?: string;
  /** The sound goes on when someone leaves the app or locks the phone. */
  background: boolean;
}

const TIME_STEP = 0.25;
/** After a jump the phone may still report the old position for a moment. */
const SETTLE = 1000;
const CHECK_TIMEOUT = 8000;
/** The view has to let go of the player first. */
const RELEASE_DELAY = 200;

export const needsServerPage = (type: VideoSource['type']) => type === 'youtube' || type === 'vimeo' || type === 'loom' || type === 'protected';

interface Failure {
  error: string;
  lostConnection: boolean;
}

/** The phone only says that it failed, so the address itself has to tell why. */
async function explainFailure(url: string, headers: Record<string, string> | undefined): Promise<Failure> {
  const request = new AbortController();
  const timer = setTimeout(() => request.abort(), CHECK_TIMEOUT);
  try {
    const { status } = await fetch(url, { method: 'HEAD', signal: request.signal, ...(headers && { headers }) });
    if (status === 401 || status === 403) return { error: 'You do not have access to this video, or the link has expired.', lostConnection: false };
    if (status === 404 || status === 410) return { error: 'This video was not found or is not supported.', lostConnection: false };
    if (status >= 500) return { error: CONNECTION_LOST, lostConnection: true };
    return { error: 'This video cannot be played.', lostConnection: false };
  } catch {
    return { error: CONNECTION_LOST, lostConnection: true };
  } finally {
    clearTimeout(timer);
  }
}

/** One choice per height, the largest first. */
function pickSizes(tracks: VideoTrack[]): Array<{ width: number; height: number }> {
  const sizes = new Map(tracks.filter(({ size }) => size.height > 0).map(({ size }) => [size.height, size]));
  return [...sizes.values()].sort((a, b) => b.height - a.height);
}

/** Plays with the phone's own player: AVPlayer on an iPhone and ExoPlayer on Android. */
export async function openVideo(place: VideoPlace, source: VideoSource, options: ProviderOptions): Promise<Provider> {
  if (needsServerPage(source.type)) throw new Error('In an app this video only plays through the Prestige server. Use RemotePlayer.');
  const { onChange, token, title } = options;
  const { headers, artwork, background } = place.settings();
  const isHls = source.type === 'cloudflare' || source.type === 'hls';
  const uri = source.type === 'cloudflare' ? `${cloudflareBase(source, token)}/manifest/video.m3u8` : source.id;
  const player = createVideoPlayer({
    uri, contentType: isHls ? 'hls' : 'auto', ...(headers && { headers }), metadata: { title, ...(artwork && { artwork }) },
  });
  player.timeUpdateEventInterval = TIME_STEP;
  player.preservesPitch = true;
  player.muted = options.muted;
  player.volume = options.volume;
  player.staysActiveInBackground = background;
  player.showNowPlayingNotification = background;

  let ready = false;
  let wanted = false;
  let startAt = options.startAt;
  let captionIndex = -1;
  let sizes: ReturnType<typeof pickSizes> = [];
  let target: { time: number; until: number } | null = null;
  let isClosed = false;

  // The example also opens in a browser, where this question cannot be asked.
  const canPip = source.type !== 'audio' && Platform.OS !== 'web' && isPictureInPictureSupported();
  onChange({ capabilities: { rate: true, quality: false, pip: canPip } });

  const showCaption = () => { player.subtitleTrack = player.availableSubtitleTracks[captionIndex] ?? null; };
  const reportTracks = () => {
    onChange({
      nativeCaptions: player.availableSubtitleTracks.map(({ label, language }, index) => ({
        id: `native-${index}`, label: label || language || `Captions ${index + 1}`, lang: language,
      })),
    });
    // The phone turns captions on by itself; the player decides that here.
    showCaption();
    sizes = pickSizes(player.availableVideoTracks);
    onChange({ qualities: sizes.map(({ height }, id) => ({ id, label: `${height}p` })), capabilities: { rate: true, pip: canPip, quality: sizes.length > 1 } });
  };
  const seek = (time: number) => {
    target = { time, until: Date.now() + SETTLE };
    if (ready) player.currentTime = time;
    else startAt = time;
  };
  const becomeReady = () => {
    if (!ready) {
      ready = true;
      if (startAt > 0 && (player.duration <= 0 || startAt < player.duration)) seek(startAt);
      onChange({ ready: true, duration: Math.max(0, player.duration) });
      reportTracks();
      if (wanted) player.play();
    }
    if (player.playing || !wanted) onChange({ buffering: false });
  };
  const fail = async () => {
    wanted = false;
    const failure = await explainFailure(uri, headers);
    if (!isClosed) onChange({ ...failure, playing: false });
  };

  const listeners = [
    player.addListener('statusChange', ({ status }) => {
      if (status === 'readyToPlay') becomeReady();
      if (status === 'loading' && wanted) onChange({ buffering: true });
      if (status === 'error') void fail();
    }),
    player.addListener('playingChange', ({ isPlaying }) => {
      if (isPlaying) {
        wanted = true;
        onChange({ playing: true, buffering: false, ended: false });
      } else if (wanted && player.status === 'loading') {
        // Waiting for the next part of the video is not a pause.
        onChange({ buffering: true });
      } else if (player.status !== 'error') {
        wanted = false;
        onChange({ playing: false, buffering: false });
      }
    }),
    player.addListener('timeUpdate', ({ currentTime, bufferedPosition }) => {
      if (target && Date.now() < target.until && Math.abs(currentTime - target.time) > TIME_STEP * 4) return;
      target = null;
      onChange({ currentTime, buffered: Math.max(0, bufferedPosition) });
    }),
    player.addListener('sourceLoad', ({ duration }) => {
      onChange({ duration: Math.max(0, duration) });
      if (ready) reportTracks();
    }),
    player.addListener('availableSubtitleTracksChange', () => { if (ready) reportTracks(); }),
    player.addListener('playToEnd', () => {
      wanted = false;
      onChange({ playing: false, buffering: false, ended: true });
    }),
  ];
  if (player.status === 'readyToPlay') becomeReady();
  place.show(player);

  return {
    video: null,
    native: true,
    play: () => {
      wanted = true;
      player.play();
    },
    pause: () => {
      wanted = false;
      player.pause();
      onChange({ playing: false, buffering: false });
    },
    seek: (time) => {
      seek(time);
      onChange({ currentTime: time });
    },
    setVolume: (volume) => { player.volume = volume; },
    setMuted: (muted) => { player.muted = muted; },
    setRate: (rate) => {
      player.playbackRate = rate;
      onChange({ rate });
    },
    setQuality: (id) => {
      player.maxResolution = sizes[id] ?? null;
      onChange({ quality: id });
    },
    setNativeCaption: (id) => {
      captionIndex = id === null ? -1 : Number(id.replace('native-', ''));
      if (ready) showCaption();
    },
    destroy: () => {
      isClosed = true;
      for (const listener of listeners) listener.remove();
      player.pause();
      place.show(null);
      setTimeout(() => player.release(), RELEASE_DELAY);
    },
  };
}
