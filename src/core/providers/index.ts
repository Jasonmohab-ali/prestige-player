import type { SourceType } from '../types';
import { createHtml5 } from './html5';
import { createLoom } from './loom';
import { createVimeo } from './vimeo';
import { createYouTube } from './youtube';
import type { ProviderFactory } from './types';

export const providers: Record<SourceType, ProviderFactory> = {
  cloudflare: createHtml5,
  hls: createHtml5,
  file: createHtml5,
  audio: createHtml5,
  protected: createHtml5,
  youtube: createYouTube,
  vimeo: createVimeo,
  loom: createLoom,
};
