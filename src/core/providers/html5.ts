import type Hls from 'hls.js';
import { cloudflareBase } from '../source';
import type { CaptionOption } from '../types';
import { openLockedStream } from './locked-stream';
import { CONNECTION_LOST, type ProviderFactory } from './types';

const MEDIA_ERRORS: Record<number, string> = {
  2: CONNECTION_LOST,
  3: 'This video cannot be played.',
  4: 'This video was not found or is not supported.',
};

/** A jump inside the part that is loaded also stalls for a moment. */
const STALL = 1500;

/** Cloudflare Stream, HLS, mp4/webm and audio through the browser's own video element. */
export const createHtml5: ProviderFactory = async (container, options) => {
  const { source, onChange } = options;
  const isLocked = source.type === 'protected';
  const isHls = isLocked || source.type === 'cloudflare' || source.type === 'hls';
  const locked = isLocked ? await openLockedStream(new URL(source.id, window.location.href).href) : null;
  const url = locked?.manifest ?? (source.type === 'cloudflare' ? `${cloudflareBase(source, options.token)}/manifest/video.m3u8` : source.id);
  // A separate window or another screen leaves out the watermark.
  const canPip = !isLocked && source.type !== 'audio' && document.pictureInPictureEnabled === true;

  const video = document.createElement('video');
  video.className = 'pp-media';
  video.playsInline = options.playsInline;
  video.preload = options.performance === 'playback' ? 'auto' : 'metadata';
  video.muted = options.muted;
  video.volume = options.volume;
  video.setAttribute('aria-label', options.title);
  if (isLocked) {
    video.disablePictureInPicture = true;
    video.disableRemotePlayback = true;
  }
  container.append(video);

  const listeners = new AbortController();
  const on = (type: string, handler: () => void) => video.addEventListener(type, handler, { signal: listeners.signal });
  let hls: Hls | null = null;
  let recovered = false;

  const duration = () => (Number.isFinite(video.duration) ? video.duration : 0);
  const buffered = () => (video.buffered.length > 0 ? video.buffered.end(video.buffered.length - 1) : 0);
  const captionTracks = () => Array.from(video.textTracks).filter((track) => ['subtitles', 'captions'].includes(track.kind));

  let stallTimer: number | undefined;
  /** Without internet a browser and hls.js keep waiting in silence, so the viewer would only see the loader. */
  const checkConnection = () => {
    window.clearTimeout(stallTimer);
    if (navigator.onLine) return;
    stallTimer = window.setTimeout(() => {
      if (!navigator.onLine && !video.paused && video.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) {
        onChange({ error: CONNECTION_LOST, lostConnection: true, playing: false });
      }
    }, STALL);
  };

  const reportCaptions = () => {
    const nativeCaptions: CaptionOption[] = captionTracks().map((track, index) => ({
      id: `native-${index}`, label: track.label || track.language || `Captions ${index + 1}`, lang: track.language,
    }));
    onChange({ nativeCaptions });
  };

  on('loadedmetadata', () => {
    if (options.startAt > 0 && options.startAt < duration()) video.currentTime = options.startAt;
    onChange({ ready: true, duration: duration() });
  });
  on('durationchange', () => onChange({ duration: duration() }));
  on('timeupdate', () => onChange({ currentTime: video.currentTime }));
  on('seeked', () => onChange({ currentTime: video.currentTime, buffering: false }));
  on('progress', () => onChange({ buffered: buffered() }));
  on('play', () => onChange({ playing: true, ended: false }));
  on('playing', () => onChange({ playing: true, buffering: false, ended: false }));
  on('pause', () => onChange({ playing: false, buffering: false }));
  on('waiting', () => {
    onChange({ buffering: true });
    checkConnection();
  });
  on('ended', () => onChange({ playing: false, buffering: false, ended: true }));
  on('volumechange', () => onChange({ volume: video.volume, muted: video.muted }));
  on('ratechange', () => onChange({ rate: video.playbackRate }));
  on('error', () => {
    // With HLS, hls.js itself decides about recovery.
    if (hls || !video.error) return;
    // Without internet a browser reports that the video does not exist.
    const lostConnection = video.error.code === 2 || (video.error.code === 4 && !navigator.onLine);
    onChange({ error: lostConnection ? CONNECTION_LOST : (MEDIA_ERRORS[video.error.code] ?? MEDIA_ERRORS[3]!), lostConnection, playing: false });
  });
  for (const type of ['addtrack', 'removetrack']) {
    video.textTracks.addEventListener(type, reportCaptions, { signal: listeners.signal });
  }

  onChange({ capabilities: { rate: true, quality: false, pip: canPip }, mark: locked?.mark ?? null });

  if (isHls) {
    const { default: HlsPlayer } = await import('hls.js');
    if (HlsPlayer.isSupported()) {
      const instance = new HlsPlayer({ ...(locked && { loader: locked.loader }), startPosition: options.startAt > 0 ? options.startAt : -1, capLevelToPlayerSize: true });
      hls = instance;
      instance.subtitleDisplay = false;
      instance.on(HlsPlayer.Events.MANIFEST_PARSED, () => {
        const qualities = instance.levels
          .map((level, id) => ({ id, height: level.height, label: level.height ? `${level.height}p` : `${Math.round(level.bitrate / 1000)} kbps` }))
          .sort((a, b) => b.height - a.height)
          .map(({ id, label }) => ({ id, label }));
        onChange({
          qualities,
          quality: -1,
          capabilities: { rate: true, pip: canPip, quality: qualities.length > 1 },
        });
      });
      instance.on(HlsPlayer.Events.ERROR, (_, data) => {
        if (!data.fatal) {
          checkConnection();
          return;
        }
        if (data.type === HlsPlayer.ErrorTypes.MEDIA_ERROR && !recovered) {
          recovered = true;
          instance.recoverMediaError();
          return;
        }
        const code = data.response?.code ?? 0;
        const denied = code === 401 || code === 403;
        const missing = code === 404 || code === 410;
        const lostConnection = data.type === HlsPlayer.ErrorTypes.NETWORK_ERROR && !denied && !missing;
        onChange({
          error: denied ? 'You do not have access to this video, or the link has expired.' : lostConnection ? CONNECTION_LOST : MEDIA_ERRORS[missing ? 4 : 3]!,
          lostConnection, playing: false,
        });
      });
      instance.loadSource(url);
      instance.attachMedia(video);
    } else if (isLocked) {
      throw new Error('This browser is too old for protected video. Update it, or use iOS 17.1 or newer.');
    } else {
      video.src = url;
    }
  } else {
    video.src = url;
  }

  return {
    video,
    play: () => video.play(),
    pause: () => video.pause(),
    seek: (time) => { video.currentTime = time; },
    setVolume: (volume) => { video.volume = volume; },
    setMuted: (muted) => { video.muted = muted; },
    setRate: (rate) => { video.playbackRate = rate; },
    setQuality: (id) => {
      if (!hls) return;
      hls.nextLevel = id;
      onChange({ quality: id });
    },
    setNativeCaption: (id) => {
      const tracks = captionTracks();
      const chosen = id === null ? -1 : Number(id.replace('native-', ''));
      tracks.forEach((track, index) => { track.mode = index === chosen ? 'hidden' : 'disabled'; });
      if (hls) {
        const track = tracks[chosen];
        hls.subtitleTrack = track ? hls.subtitleTracks.findIndex((item) => item.name === track.label || item.lang === track.language) : -1;
      }
    },
    destroy: () => {
      listeners.abort();
      window.clearTimeout(stallTimer);
      hls?.destroy();
      video.pause();
      video.removeAttribute('src');
      video.load();
      video.remove();
    },
  };
};
