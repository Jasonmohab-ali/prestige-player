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
/** In een iframe bepaalt de website de maat; de speler vult die helemaal, ook met knoppen onder de video. */
const EMBED_CSS = `html, body, #player, .pp-slot { height: 100%; margin: 0; }
body { font: 1rem/1.5 system-ui, sans-serif; background: transparent; }
.pp { height: 100%; display: flex; flex-direction: column; }
.pp:not([data-audio]) > .pp-stage { flex: 1; min-height: 0; aspect-ratio: auto !important; }`;

/** Kant-en-klare deelbare pagina voor één video, of alleen de speler voor in een iframe. */
export function videoPage(row: MediaRow, config: MediaItem, url: URL, embed: boolean): Response {
  const { id, title } = row;
  const isPrivate = row.private === 1;
  const schema = videoSchema({ ...config, title, uploadDate: row.updated_at.slice(0, 10), pageUrl: `${url.origin}${url.pathname}` });
  const html = `<!doctype html>
<html lang="nl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
${config.description ? `<meta name="description" content="${escapeHtml(config.description)}">` : ''}
<meta property="og:title" content="${escapeHtml(title)}">
${isPrivate || embed ? '<meta name="robots" content="noindex">' : `<script type="application/ld+json">${scriptJson(schema)}</script>`}
<style>
${embed ? EMBED_CSS : PAGE_CSS}
</style>
</head>
<body>
${embed ? '<div id="player"></div>' : `<main>
<div id="player"></div>
<h1>${escapeHtml(title)}</h1>
${config.description ? `<p>${escapeHtml(config.description)}</p>` : ''}
</main>`}
<script type="module">
import { mount, reportTo } from '/prestige-player.js';
const post = async (path, body) => {
  const response = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!response.ok) throw new Error('Verzoek mislukt: ' + response.status);
  return response.json();
};
mount('#player', {
  ...${scriptJson({ ...config, title, videoId: id })},
  analytics: [reportTo('/api/views')],
  onEmail: (email, videoId) => post('/api/emails', { email, videoId }),
  ${isPrivate ? `getToken: async () => (await post('/api/token/' + ${scriptJson(id)}, {})).token,` : ''}
});
</script>
</body>
</html>`;
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Content-Type-Options': 'nosniff' } });
}
