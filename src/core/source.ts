import type { VideoSource } from './types';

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

/** Herkent de videodienst aan een link. Een los Cloudflare-id van 32 tekens mag ook. */
export function parseSource(input: string | VideoSource): VideoSource {
  if (typeof input !== 'string') return input;
  const value = input.trim();
  if (CF_ID.test(value)) return { type: 'cloudflare', id: value };

  const url = parseUrl(value);
  if (!url || !/^(https?|blob|data):$/.test(url.protocol)) throw new Error(`Geen geldige videolink: ${value}`);

  if (hostIs(url, 'youtube.com') || hostIs(url, 'youtu.be') || hostIs(url, 'youtube-nocookie.com')) {
    const id = youtubeId(url);
    if (!id) throw new Error(`Geen video-id gevonden in deze YouTube-link: ${value}`);
    return { type: 'youtube', id };
  }
  if (hostIs(url, 'vimeo.com')) {
    const match = url.pathname.match(/\/(?:video\/)?(\d+)(?:\/([a-f0-9]+))?/);
    if (!match?.[1]) throw new Error(`Geen video-id gevonden in deze Vimeo-link: ${value}`);
    const hash = match[2] ?? url.searchParams.get('h') ?? undefined;
    return { type: 'vimeo', id: match[1], ...(hash && { hash }) };
  }
  if (hostIs(url, 'loom.com')) {
    const id = url.pathname.match(/\/(?:share|embed)\/(?:[\w-]*-)?([a-f0-9]{32})/)?.[1];
    if (!id) throw new Error(`Geen video-id gevonden in deze Loom-link: ${value}`);
    return { type: 'loom', id };
  }
  if (hostIs(url, 'cloudflarestream.com') || hostIs(url, 'videodelivery.net')) {
    // Het eerste stuk van het pad is een video-id of een ondertekend token.
    const id = url.pathname.split('/')[1];
    if (!id) throw new Error(`Geen video-id gevonden in deze Cloudflare-link: ${value}`);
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

/** Vaste sleutel voor opgeslagen positie en statistieken. */
export function sourceKey(source: VideoSource): string {
  return `${source.type}:${source.id}`;
}

export function defaultPoster(source: VideoSource, token?: string): string | null {
  if (source.type === 'youtube') return `https://i.ytimg.com/vi/${source.id}/maxresdefault.jpg`;
  if (source.type === 'cloudflare') return `${cloudflareBase(source, token)}/thumbnails/thumbnail.jpg?height=720`;
  return null;
}

/** Vimeo en Loom geven hun stilstaande beeld alleen via oEmbed. */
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
