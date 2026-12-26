import type { ProviderFactory } from './types';

const ORIGIN = 'https://www.loom.com';
const READY_TIMEOUT = 15000;

interface LoomMessage {
  context?: string;
  event?: string;
  value?: unknown;
}

function readMessage(data: unknown): LoomMessage | null {
  if (typeof data !== 'string') return null;
  try {
    const message = JSON.parse(data) as LoomMessage;
    return message.context === 'player.js' ? message : null;
  } catch {
    return null;
  }
}

/** Loom luistert naar het open Player.js-protocol via postMessage. Snelheid kan daarmee niet worden ingesteld. */
export const createLoom: ProviderFactory = (container, options) => {
  const { source, onChange } = options;
  const frame = document.createElement('iframe');
  frame.className = 'pp-media';
  frame.allow = 'autoplay; fullscreen; encrypted-media';
  frame.title = options.title;
  const query = new URLSearchParams({ hide_owner: 'true', hide_share: 'true', hide_title: 'true', hideEmbedTopBar: 'true' });
  frame.src = `${ORIGIN}/embed/${source.id}?${query}`;

  const send = (method: string, value?: unknown) =>
    frame.contentWindow?.postMessage(JSON.stringify({ context: 'player.js', version: '0.0.11', method, value, listener: `pp-${method}-${String(value)}` }), ORIGIN);

  return new Promise((resolve, reject) => {
    let ready = false;
    let duration = 0;
    const receive = (event: MessageEvent<unknown>) => {
      if (event.source !== frame.contentWindow || event.origin !== ORIGIN) return;
      const message = readMessage(event.data);
      if (!message) return;
      if (message.event === 'ready') {
        if (ready) return;
        ready = true;
        window.clearTimeout(timeout);
        for (const name of ['play', 'pause', 'ended', 'timeupdate', 'error']) send('addEventListener', name);
        send('getDuration');
        send('setVolume', Math.round(options.volume * 100));
        send(options.muted ? 'mute' : 'unmute');
        if (options.startAt > 0) send('setCurrentTime', options.startAt);
        onChange({ ready: true, capabilities: { rate: false, pip: false, quality: false } });
        resolve(provider);
      } else if (message.event === 'getDuration' && typeof message.value === 'number') {
        duration = message.value;
        onChange({ duration });
      } else if (message.event === 'play') {
        onChange({ playing: true, buffering: false, ended: false });
      } else if (message.event === 'pause') {
        onChange({ playing: false, buffering: false });
      } else if (message.event === 'ended') {
        onChange({ playing: false, ended: true, currentTime: duration });
      } else if (message.event === 'timeupdate') {
        const value = message.value as { seconds?: number; duration?: number } | undefined;
        if (typeof value?.seconds !== 'number') return;
        if (value.duration) duration = value.duration;
        onChange({ currentTime: value.seconds, duration });
      }
    };
    const destroy = () => {
      window.clearTimeout(timeout);
      window.removeEventListener('message', receive);
      frame.remove();
    };
    const timeout = window.setTimeout(() => {
      destroy();
      reject(new Error('Loom reageert niet. Staat de video op openbaar?'));
    }, READY_TIMEOUT);

    const provider = {
      video: null,
      play: () => send('play'),
      pause: () => send('pause'),
      seek: (time: number) => { send('setCurrentTime', time); onChange({ currentTime: time }); },
      setVolume: (volume: number) => { send('setVolume', Math.round(volume * 100)); onChange({ volume }); },
      setMuted: (muted: boolean) => { send(muted ? 'mute' : 'unmute'); onChange({ muted }); },
      setRate: () => {},
      setQuality: () => {},
      setNativeCaption: () => {},
      destroy,
    };
    window.addEventListener('message', receive);
    container.append(frame);
  });
};
