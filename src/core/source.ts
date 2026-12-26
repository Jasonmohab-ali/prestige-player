import type { MediaItem, VideoSource } from './types';

const AUDIO = /\.(mp3|wav|m4a|aac|ogg|oga|flac)$/i;
const CF_ID = /^[a-f0-9]{32}$/i;

function parseUrl(value: string): URL | null {
  try {
    return new URL(value, 'https://relative.invalid');
  } catch {
    return null;
  }
}

function hostIs(url: URL, domain: string): boolean {
  return url.hostname === domain || url.hostname.endsWith(`.${domain}`);
}

function youtubeId(url: URL): string | null {
  const segments = url.pathname.split('/').filter(Boolean);
  const candidate = hostIs(url, 'youtu.be')
    ? segments[0]
    : (url.searchParams.get('v') ?? (['embed', 'shorts', 'live', 'v'].includes(segments[0] ?? '') ? segments[1] : null));
  return candidate && /^[\w-]{11}$/.test(candidate) ? candidate : null;
}

/** Recognizes the video service from a link. A bare 32-character Cloudflare id works too. */
export function parseSource(input: string | VideoSource): VideoSource {
  if (typeof input !== 'string') return input;
  const value = input.trim();
  if (CF_ID.test(value)) return { type: 'cloudflare', id: value };

  const url = parseUrl(value);
  if (!url || !/^(https?|blob|data):$/.test(url.protocol)) throw new Error(`Not a valid video link: ${value}`);

  if (hostIs(url, 'youtube.com') || hostIs(url, 'youtu.be') || hostIs(url, 'youtube-nocookie.com')) {
    const id = youtubeId(url);
    if (!id) throw new Error(`No video id found in this YouTube link: ${value}`);
    return { type: 'youtube', id };
  }
  if (hostIs(url, 'vimeo.com')) {
    const match = url.pathname.match(/\/(?:video\/)?(\d+)(?:\/([a-f0-9]+))?/);
    if (!match?.[1]) throw new Error(`No video id found in this Vimeo link: ${value}`);
    const hash = match[2] ?? url.searchParams.get('h') ?? undefined;
    return { type: 'vimeo', id: match[1], ...(hash && { hash }) };
  }
  if (hostIs(url, 'loom.com')) {
    const id = url.pathname.match(/\/(?:share|embed)\/(?:[\w-]*-)?([a-f0-9]{32})/)?.[1];
    if (!id) throw new Error(`No video id found in this Loom link: ${value}`);
    return { type: 'loom', id };
  }
  if (hostIs(url, 'cloudflarestream.com') || hostIs(url, 'videodelivery.net')) {
    // The first part of the path is a video id or a signed token.
    const id = url.pathname.split('/')[1];
    if (!id) throw new Error(`No video id found in this Cloudflare link: ${value}`);
    const customerCode = url.hostname.match(/^customer-([a-z0-9]+)\./)?.[1];
    return { type: 'cloudflare', id, ...(customerCode && { customerCode }) };
  }
  if (/\/api\/play\/[\w-]+$/.test(url.pathname)) return { type: 'protected', id: value };
  if (/\.m3u8$/i.test(url.pathname)) return { type: 'hls', id: value };
  if (AUDIO.test(url.pathname) || value.startsWith('data:audio/')) return { type: 'audio', id: value };
  return { type: 'file', id: value };
}

export function cloudflareBase(source: VideoSource, token?: string): string {
  const host = source.customerCode ? `customer-${source.customerCode}.cloudflarestream.com` : 'videodelivery.net';
  return `https://${host}/${token ?? source.id}`;
}

/** Stable key for saved position and analytics. */
export function sourceKey(source: VideoSource): string {
  return `${source.type}:${source.id}`;
}

export function defaultPoster(source: VideoSource, token?: string): string | null {
  if (source.type === 'youtube') return `https://i.ytimg.com/vi/${source.id}/maxresdefault.jpg`;
  if (source.type === 'cloudflare') return `${cloudflareBase(source, token)}/thumbnails/thumbnail.jpg?height=720`;
  return null;
}

/** Vimeo and Loom only provide their poster image through oEmbed. */
export async function fetchPoster(source: VideoSource, signal: AbortSignal): Promise<string | null> {
  const page = source.type === 'loom'
    ? `https://www.loom.com/v1/oembed?url=https://www.loom.com/share/${source.id}`
    : source.type === 'vimeo'
      ? `https://vimeo.com/api/oembed.json?width=1280&url=https://vimeo.com/${source.id}${source.hash ? `/${source.hash}` : ''}`
      : null;
  if (!page) return null;
  const response = await fetch(page, { signal });
  if (!response.ok) return null;
  const data = (await response.json()) as { thumbnail_url?: unknown };
  return typeof data.thumbnail_url === 'string' ? data.thumbnail_url : null;
}

/** Id of an mp3 in the storage of the Prestige server. The address itself never plays; only the copy lock hands out the sound. */
export function storedAudioId(src: MediaItem['src']): string | null {
  const source = parseSource(src);
  return source.type === 'audio' ? (source.id.match(/\/api\/audio\/([a-f0-9]{32})\.mp3$/)?.[1] ?? null) : null;
}
