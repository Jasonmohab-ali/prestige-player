import { AppState, Platform as Phone } from 'react-native';
import type { Platform } from '../core/platform';
import type { VideoSource, ViewPlatform } from '../core/types';
import { openVideo, type VideoPlace } from './provider';

export const phonePlatform = (): ViewPlatform => (Phone.OS === 'ios' || Phone.OS === 'android' ? Phone.OS : 'web');

/** Only has to differ from every other viewing; it guards nothing. */
const randomId = () => Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');

export const app = (source: VideoSource): Platform<VideoPlace> => ({
  name: phonePlatform,
  open: (place) => ({ provider: (options) => openVideo(place, source, options), remove: () => place.show(null) }),
  // An app does not know without another package. A failed request tells it just as well.
  isOnline: () => true,
  newId: () => globalThis.crypto?.randomUUID?.() ?? randomId(),
  watch: ({ leave, online }) => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'background') leave();
      if (state === 'active') online();
    });
    return () => listener.remove();
  },
});
