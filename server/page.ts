import { videoSchema } from '../src/react/VideoSchema';
import type { MediaItem } from '../src/core/types';
import type { MediaRow } from './library';

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!);
const scriptJson = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');

const PAGE_CSS = `body { margin: 0; padding: clamp(16px, 4vw, 48px); font: 1.0625rem/1.55 system-ui, sans-serif; color: #1c1216; background: #f3f1f2; }
main { max-width: 1040px; margin: 0 auto; }
h1 { margin: 20px 0 8px; font-size: clamp(1.5rem, 4vw, 2.25rem); line-height: 1.15; }
p { max-width: 68ch; }`;
/** In an iframe the website sets the size; the player fills it completely, also with buttons below the video. */
const EMBED_CSS = `html, body, #player, .pp-slot { height: 100%; margin: 0; }
body { font: 1rem/1.5 system-ui, sans-serif; background: transparent; }
.pp { height: 100%; display: flex; flex-direction: column; }
.pp:not([data-audio]) > .pp-stage { flex: 1; min-height: 0; aspect-ratio: auto !important; }`;

interface Page {
  title: string;
  description?: string | undefined;
  language: string | undefined;
  embed: boolean;
  /** Extra tags for search engines. */
  head: string;
  script: string;
}

function htmlPage({ title, description, language, embed, head, script }: Page): Response {
  const html = `<!doctype html>
<html lang="${language ?? 'en'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
${description ? `<meta name="description" content="${escapeHtml(description)}">` : ''}
<meta property="og:title" content="${escapeHtml(title)}">
${head}
<style>
${embed ? EMBED_CSS : PAGE_CSS}
</style>
</head>
<body>
${embed ? '<div id="player"></div>' : `<main>
<div id="player"></div>
<h1>${escapeHtml(title)}</h1>
${description ? `<p>${escapeHtml(description)}</p>` : ''}
</main>`}
<script type="module">
${script}
</script>
</body>
</html>`;
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Content-Type-Options': 'nosniff' } });
}

const HIDDEN = '<meta name="robots" content="noindex">';
/** The player itself stays out of the search results, but the page it is embedded in may use it. */
const ONLY_EMBEDDED = '<meta name="robots" content="noindex, indexifembedded">';

/** Ready-made shareable page for one video, or only the player for use in an iframe. */
export function videoPage(row: MediaRow, config: MediaItem, url: URL, embed: boolean): Response {
  const { id, title } = row;
  const schema = videoSchema({ ...config, title, uploadDate: row.updated_at.slice(0, 10), pageUrl: `${url.origin}${url.pathname}` });
  return htmlPage({
    title, description: config.description, language: config.language, embed,
    head: row.private === 1 ? HIDDEN : embed ? ONLY_EMBEDDED : `<script type="application/ld+json">${scriptJson(schema)}</script>`,
    script: `import { mount, reportTo } from '/prestige-player.js';
const post = async (path, body) => {
  const response = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!response.ok) throw new Error('Request failed: ' + response.status);
  return response.json();
};
mount('#player', {
  ...${scriptJson({ ...config, title, videoId: id })},
  analytics: [reportTo('/api/views')],
  onEmail: (email, videoId, details) => post('/api/emails', { ...details, email, videoId }),
});`,
  });
}

export function playlistPage({ id, title, language }: { id: string; title: string; language: string }, embed: boolean): Response {
  return htmlPage({
    title, language, embed, head: embed ? ONLY_EMBEDDED : '',
    script: `import { mountRemotePlaylist } from '/prestige-player.js';
mountRemotePlaylist('#player', { id: ${scriptJson(id)}, server: location.origin });`,
  });
}
