import { appDetails, appPlatform } from './app-frame';
import { BaseController, findActive, type ControllerOptions } from './base-controller';
import type { Platform } from './platform';
import { providers } from './providers';
import type { VideoSource } from './types';

export { OVER_INTERRUPT } from './base-controller';
export type { ControllerOptions, Interrupt, PlayerState } from './base-controller';

const browser = (source: VideoSource): Platform<HTMLElement> => ({
  name: appPlatform,
  open: (container) => {
    const mount = document.createElement('div');
    mount.className = 'pp-mount';
    container.append(mount);
    return { provider: (options) => providers[source.type](mount, options), remove: () => mount.remove() };
  },
  closesSilently: () => appDetails() !== null,
  isOnline: () => navigator.onLine,
  newId: () => crypto.randomUUID(),
  watch: ({ leave, online }) => {
    const lifetime = new AbortController();
    const { signal } = lifetime;
    window.addEventListener('pagehide', leave, { signal });
    document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); }, { signal });
    window.addEventListener('online', online, { signal });
    return () => lifetime.abort();
  },
  leavePip: ({ video }) => {
    if (video && document.pictureInPictureElement === video) void document.exitPictureInPicture();
  },
});

/** Controls one player on a web page, independent of React. */
export class PlayerController extends BaseController<HTMLElement> {
  constructor(options: ControllerOptions) {
    super(options, browser(options.source));
  }

  get video(): HTMLVideoElement | null {
    return this.provider?.video ?? this.place?.querySelector<HTMLVideoElement>('.pp-mount video') ?? null;
  }
}

/** The player that was last active, or the one with the requested id. */
export function findPlayer(videoId?: string): PlayerController | undefined {
  const found = findActive(videoId);
  return found instanceof PlayerController ? found : undefined;
}
