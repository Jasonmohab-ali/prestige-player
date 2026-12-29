import type { Provider, ProviderOptions } from './providers/types';
import type { ViewPlatform } from './types';

/** One attempt to open a video. */
export interface Opening {
  provider(options: ProviderOptions): Promise<Provider>;
  /** Clears the place again, also when the provider never came. */
  remove(): void;
}

/** What the player needs from the browser or the app it runs in. */
export interface Platform<Place> {
  name(): ViewPlatform;
  open(place: Place): Opening;
  /** An app can close a page without warning, so a page in an app reports more often. */
  closesSilently?(): boolean;
  isOnline(): boolean;
  newId(): string;
  /** `leave` when the viewer may not come back, `online` when the connection returns. Gives back a function that stops it. */
  watch(callbacks: { leave: () => void; online: () => void }): () => void;
  /** A screen over the video would stay out of sight behind a separate window. */
  leavePip?(provider: Provider): void;
}
