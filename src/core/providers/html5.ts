import type Hls from 'hls.js';
import { cloudflareBase } from '../source';
import type { CaptionOption } from '../types';
import type { ProviderFactory } from './types';

const MEDIA_ERRORS: Record<number, string> = {
  2: 'De verbinding viel weg tijdens het laden.',
  3: 'Deze video kan niet worden afgespeeld.',
  4: 'Deze video is niet gevonden of wordt niet ondersteund.',
};

/** Cloudflare Stream, HLS, mp4/webm en audio via het eigen videoelement van de browser. */
export const createHtml5: ProviderFactory = async (container, options) => {
  const { source, onChange } = options;
  const isHls = source.type === 'cloudflare' || source.type === 'hls';
  const url = source.type === 'cloudflare'
    ? `${cloudflareBase(source, options.token)}/manifest/video.m3u8`
    : source.id;

  const video = document.createElement('video');
  video.className = 'pp-media';
  video.playsInline = options.playsInline;
  video.preload = options.performance === 'playback' ? 'auto' : 'metadata';
  video.muted = options.muted;
  video.volume = options.volume;
  video.setAttribute('aria-label', options.title);
  container.append(video);

  const listeners = new AbortController();
  const on = (type: string, handler: () => void) => video.addEventListener(type, handler, { signal: listeners.signal });
  let hls: Hls | null = null;
  let recovered = false;

  const duration = () => (Number.isFinite(video.duration) ? video.duration : 0);
  const buffered = () => (video.buffered.length > 0 ? video.buffered.end(video.buffered.length - 1) : 0);
  const captionTracks = () => Array.from(video.textTracks).filter((track) => ['subtitles', 'captions'].includes(track.kind));

  const reportCaptions = () => {
    const nativeCaptions: CaptionOption[] = captionTracks().map((track, index) => ({
      id: `native-${index}`, label: track.label || track.language || `Ondertitels ${index + 1}`, lang: track.language,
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
  on('waiting', () => onChange({ buffering: true }));
  on('ended', () => onChange({ playing: false, buffering: false, ended: true }));
  on('volumechange', () => onChange({ volume: video.volume, muted: video.muted }));
  on('ratechange', () => onChange({ rate: video.playbackRate }));
  on('error', () => {
    // Bij HLS beslist hls.js zelf over herstel.
    if (!hls && video.error) onChange({ error: MEDIA_ERRORS[video.error.code] ?? MEDIA_ERRORS[3]!, playing: false });
  });
  for (const type of ['addtrack', 'removetrack']) {
    video.textTracks.addEventListener(type, reportCaptions, { signal: listeners.signal });
  }

  onChange({ capabilities: { rate: true, quality: false, pip: source.type !== 'audio' && document.pictureInPictureEnabled === true } });

  if (isHls) {
    const { default: HlsPlayer } = await import('hls.js');
    if (HlsPlayer.isSupported()) {
      const instance = new HlsPlayer({ startPosition: options.startAt > 0 ? options.startAt : -1, capLevelToPlayerSize: true });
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
          capabilities: { rate: true, pip: document.pictureInPictureEnabled === true, quality: qualities.length > 1 },
        });
      });
      instance.on(HlsPlayer.Events.ERROR, (_, data) => {
        if (!data.fatal) return;
        if (data.type === HlsPlayer.ErrorTypes.MEDIA_ERROR && !recovered) {
          recovered = true;
          instance.recoverMediaError();
          return;
        }
        const denied = data.response?.code === 401 || data.response?.code === 403;
        onChange({
          error: denied ? 'Je hebt geen toegang tot deze video, of de link is verlopen.' : MEDIA_ERRORS[data.type === HlsPlayer.ErrorTypes.NETWORK_ERROR ? 2 : 3]!,
          playing: false,
        });
      });
      instance.loadSource(url);
      instance.attachMedia(video);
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
      hls?.destroy();
      video.pause();
      video.removeAttribute('src');
      video.load();
      video.remove();
    },
  };
};
