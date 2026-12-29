import { videoSchema } from '../src/react/VideoSchema';
import type { MediaItem } from '../src/core/types';
import type { MediaRow } from './library';
import type { PageTags } from '../src/standalone/page-tags';
import { escapeHtml } from './mail-text';

const scriptJson = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');

const PAGE_CSS = `body { margin: 0; padding: clamp(16px, 4vw, 48px); font: 1.0625rem/1.55 system-ui, sans-serif; color: #000; background: #fff; }
main { max-width: 1040px; margin: 0 auto; }
h1 { margin: 20px 0 8px; font-size: clamp(1.5rem, 4vw, 2.25rem); line-height: 1.15; }
p { max-width: 68ch; }
.measure-ask { position: fixed; z-index: 10; inset: auto 12px 12px; box-sizing: border-box; max-width: 34rem; max-height: calc(100dvh - 24px); margin: 0 auto; padding: 20px; overflow: auto; background: #fff; border: 1px solid #000; border-radius: 12px; }
.measure-ask[hidden], .measure-again[hidden] { display: none; }
.measure-ask h2 { margin: 0 0 6px; font-size: 1.125rem; line-height: 1.3; }
.measure-ask p { margin: 0 0 16px; font-size: .9375rem; }
.measure-ask a { color: inherit; }
.measure-ask div { display: grid; grid-template-columns: repeat(auto-fit, minmax(8.5rem, 1fr)); gap: 8px; }
@media (max-width: 480px) { .measure-ask div { grid-template-columns: 1fr; } }
.measure-ask button { min-height: 44px; padding: 8px 12px; font: inherit; font-weight: 600; color: #000; background: #fff; border: 1.5px solid #000; border-radius: 8px; cursor: pointer; }
.measure-ask button:hover { color: #fff; background: #000; }
.measure-again { display: block; min-height: 44px; margin: 24px auto 0; padding: 0 8px; font: inherit; font-size: .9375rem; color: inherit; text-decoration: underline; background: none; border: 0; cursor: pointer; }
.measure-ask :focus-visible, .measure-again:focus-visible { outline: 3px solid #000; outline-offset: 2px; }`;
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

/** What the page does with viewing behavior besides the admin. In an iframe the website around it measures. */
function measurement(embed: boolean, tags: PageTags | null, language: string | undefined): string {
  if (embed) return '[forwardToPage(), forwardToApp()]';
  return tags && (tags.measurementId || tags.pixelId) ? `await pageTags(${scriptJson(tags)}, ${scriptJson(language ?? 'en')})` : '[]';
}

/** An app that shows this page may send its own headers along and tell who is watching. */
const APP = `const app = await waitForApp();
if (app?.headers) sendAppHeaders(app.headers);
const viewer = app?.viewer && { viewer: app.viewer };
await claimSeat(location.origin);`;

/** Ready-made shareable page for one video, or only the player for use in an iframe. */
export function videoPage(row: MediaRow, config: MediaItem, url: URL, embed: boolean, tags: PageTags | null): Response {
  const { id, title } = row;
  const schema = videoSchema({ ...config, title, uploadDate: row.updated_at.slice(0, 10), pageUrl: `${url.origin}${url.pathname}` });
  return htmlPage({
    title, description: config.description, language: config.language, embed,
    head: row.private === 1 ? HIDDEN : embed ? ONLY_EMBEDDED : `<script type="application/ld+json">${scriptJson(schema)}</script>`,
    script: `import { claimSeat, forwardToApp, forwardToPage, mount, pageTags, reportTo, sendAppHeaders, waitForApp } from '/prestige-player.js';
const post = async (path, body) => {
  const response = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!response.ok) throw new Error('Request failed: ' + response.status);
  return response.json();
};
${APP}
const own = ${measurement(embed, row.private === 1 ? null : tags, config.language)};
mount('#player', {
  ...${scriptJson({ ...config, title, videoId: id })},
  ...viewer,
  analytics: [reportTo('/api/views'), ...own],
  onEmail: (email, videoId, details) => post('/api/emails', { ...details, email, videoId }),
});`,
  });
}

export function playlistPage({ id, title, language }: { id: string; title: string; language: string }, embed: boolean, tags: PageTags | null): Response {
  return htmlPage({
    title, language, embed, head: embed ? ONLY_EMBEDDED : '',
    script: `import { claimSeat, forwardToApp, forwardToPage, mountRemotePlaylist, pageTags, sendAppHeaders, waitForApp } from '/prestige-player.js';
${APP}
mountRemotePlaylist('#player', { id: ${scriptJson(id)}, server: location.origin, ...viewer, analytics: ${measurement(embed, tags, language)} });`,
  });
}
