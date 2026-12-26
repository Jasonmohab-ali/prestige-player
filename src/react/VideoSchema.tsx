import { cloudflareBase, defaultPoster, parseSource } from '../core/source';
import { parseTime } from '../core/time';
import type { MediaItem, VideoSource } from '../core/types';

export interface VideoSchemaInput extends MediaItem {
  title: string;
  /** Datum als 2026-12-31. */
  uploadDate: string;
  durationSeconds?: number;
  pageUrl?: string;
}

function urls(source: VideoSource): { embedUrl?: string; contentUrl?: string } {
  switch (source.type) {
    case 'youtube': return { embedUrl: `https://www.youtube.com/embed/${source.id}` };
    case 'vimeo': return { embedUrl: `https://player.vimeo.com/video/${source.id}` };
    case 'loom': return { embedUrl: `https://www.loom.com/embed/${source.id}` };
    case 'cloudflare': return { embedUrl: `${cloudflareBase(source)}/iframe`, contentUrl: `${cloudflareBase(source)}/manifest/video.m3u8` };
    // Een beveiligd adres zegt Google niets en hoort niet in de pagina.
    case 'protected': return {};
    default: return { contentUrl: source.id };
  }
}

/** VideoObject volgens schema.org, met hoofdstukken als losse fragmenten. */
export function videoSchema(video: VideoSchemaInput): Record<string, unknown> {
  const source = parseSource(video.src);
  const thumbnail = video.poster ?? defaultPoster(source);
  const chapters = (video.chapters ?? []).map((chapter) => ({ title: chapter.title, time: parseTime(chapter.time) ?? 0 }));
  return {
    '@context': 'https://schema.org',
    '@type': 'VideoObject',
    name: video.title,
    description: video.description ?? video.title,
    uploadDate: video.uploadDate,
    ...(thumbnail && { thumbnailUrl: thumbnail }),
    ...(video.durationSeconds && { duration: `PT${Math.round(video.durationSeconds)}S` }),
    ...urls(source),
    ...(chapters.length > 0 && {
      hasPart: chapters.map((chapter, index) => ({
        '@type': 'Clip',
        name: chapter.title,
        startOffset: chapter.time,
        ...((chapters[index + 1]?.time ?? video.durationSeconds) !== undefined && { endOffset: chapters[index + 1]?.time ?? video.durationSeconds }),
        ...(video.pageUrl && { url: `${video.pageUrl}#t=${chapter.time}` }),
      })),
    }),
  };
}

/** Zet de gegevens voor Google op de pagina. */
export function VideoSchema(video: VideoSchemaInput) {
  // "<" wordt omgezet, zodat een titel het script-element niet kan afsluiten.
  const json = JSON.stringify(videoSchema(video)).replace(/</g, '\\u003c');
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}
