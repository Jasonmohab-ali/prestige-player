import { CopyCode, Notice } from './ui';

const KINDS = {
  video: { embed: 'embed', page: 'v', component: 'RemotePlayer', attribute: 'media', name: 'video' },
  playlist: { embed: 'embed-list', page: 'list', component: 'RemotePlaylist', attribute: 'playlist', name: 'playlist' },
} as const;

interface EmbedCodeProps {
  kind: keyof typeof KINDS;
  id: string;
  title: string;
  published: boolean;
  /** Holds something with a copy lock; browsers then only show the iframe on allowed websites. */
  locked: boolean;
  hasSites: boolean;
  /** CSS that gives the iframe its height. */
  size: string;
}

/** The code to show a video or playlist on your own website, in three flavors. */
export function EmbedCode({ kind, id, title, published, locked, hasSites, size }: EmbedCodeProps) {
  const { origin } = window.location;
  const { embed, page, component, attribute, name } = KINDS[kind];
  return (
    <>
      {!published && <Notice tone="info">Set the {name} to Published, otherwise visitors will see nothing.</Notice>}
      <CopyCode label="Anywhere: iframe" code={`<iframe src="${origin}/${embed}/${id}" title="${title.replace(/"/g, '&quot;')}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen style="width:100%;${size};border:0"></iframe>`} />
      <CopyCode label="React" code={`import { ${component} } from 'prestige-player';\nimport 'prestige-player/styles.css';\n\n<${component} server="${origin}" id="${id}" />`} />
      <CopyCode label="Plain HTML" code={`<script type="module" src="${origin}/prestige-player.js"></script>\n<prestige-player ${attribute}="${id}"></prestige-player>`} />
      {!hasSites && <small>{locked ? 'This only works' : 'React and plain HTML only work'} once your website is listed under <a href="#/settings">Settings</a>.{!locked && ' The iframe works right away.'}</small>}
      <details>
        <summary>Measure with Google Analytics, Tag Manager or the Meta Pixel</summary>
        <p>This uses the tags your website already has, after your visitors agreed there. Leave out what you do not use. Does your website already measure these videos another way? Then do not add this, or everything counts twice.</p>
        <CopyCode label="Plain HTML" code={`<prestige-player ${attribute}="${id}" analytics="google-analytics meta-pixel"></prestige-player>`} />
        <CopyCode label="React" code={`import { ${component}, googleAnalytics, metaPixel } from 'prestige-player';\n\nconst analytics = [googleAnalytics(), metaPixel()];\n\n<${component} server="${origin}" id="${id}" analytics={analytics} />`} />
        <CopyCode label="Next to the iframe, once per page" code={`<script type="module">\n  import { measureFrames, googleAnalytics, metaPixel } from '${origin}/prestige-player.js';\n  measureFrames('${origin}', [googleAnalytics(), metaPixel()]);\n</script>`} />
        <p>For Tag Manager use <code>google-tag-manager</code> or <code>googleTagManager()</code> instead of Google Analytics.</p>
      </details>
      <p><a href={`/${page}/${id}`} target="_blank" rel="noopener">Open shareable page</a></p>
    </>
  );
}
