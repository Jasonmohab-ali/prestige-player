import { defaultPoster, parseSource, storedAudioId } from '../src/core/source';
import { listMedia } from './library';
import type { Env } from './types';

const escapeXml = (text: string) => text.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[character]!);

/** Every video that everyone may see, with what Google needs to show it in the video results. */
export async function videoSitemap(env: Env, origin: string): Promise<Response> {
  const videos = (await listMedia(env)).filter((media) => media.published && !media.private);
  const pages = videos.map(({ id, title, config, protected: isProtected, updatedAt }) => {
    const source = parseSource(config.src);
    const isAudio = source.type === 'audio' || storedAudioId(config.src) !== null;
    const image = config.poster || (isProtected ? `${origin}/poster/${id}` : defaultPoster(source));
    // Google only accepts a video with an image; without one the page itself is still listed.
    const video = isAudio || !image ? '' : `
    <video:video>
      <video:thumbnail_loc>${escapeXml(image)}</video:thumbnail_loc>
      <video:title>${escapeXml(title)}</video:title>
      <video:description>${escapeXml(config.description || title)}</video:description>
      <video:player_loc>${escapeXml(`${origin}/embed/${id}`)}</video:player_loc>
      <video:publication_date>${updatedAt.replace(' ', 'T')}Z</video:publication_date>
    </video:video>`;
    return `  <url>
    <loc>${escapeXml(`${origin}/v/${id}`)}</loc>
    <lastmod>${updatedAt.slice(0, 10)}</lastmod>${video}
  </url>`;
  });
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">
${pages.join('\n')}
</urlset>
`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}

export const robots = (origin: string) =>
  new Response(`User-agent: *\nDisallow: /admin/\n\nSitemap: ${origin}/sitemap.xml\n`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
