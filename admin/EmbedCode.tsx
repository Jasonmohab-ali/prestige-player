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
      <p><a href={`/${page}/${id}`} target="_blank" rel="noopener">Open shareable page</a></p>
    </>
  );
}
