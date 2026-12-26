import { useState } from 'react';
import { parseSource, type SourceType, type VideoStats } from '../src';
import { api, playable, useLoad, type Media } from './api';
import { Icon } from './icons';
import { Pending, Thumb } from './ui';

export const SERVICES: Record<SourceType, string> = {
  cloudflare: 'Cloudflare', youtube: 'YouTube', vimeo: 'Vimeo', loom: 'Loom', hls: 'HLS-stream', file: 'Videobestand', audio: 'Audio', protected: 'Beveiligde video',
};
const load = async (signal: AbortSignal) => {
  const [media, stats] = await Promise.all([api.media(signal), api.stats(null, signal)]);
  return { media, stats: new Map(stats.map((item) => [item.videoId, item])) };
};

/** Hoeveel kijkers er op elk moment nog over zijn, van begin (links) tot einde (rechts). */
function WatchLine({ stats }: { stats: VideoStats }) {
  const line = stats.retention.map((count, percent) => `${percent},${38 - Math.min(1, count / stats.views) * 34}`).join(' L');
  return (
    <svg viewBox="0 0 99 40" preserveAspectRatio="none" aria-hidden="true">
      <path d={`M0,40 L${line} L99,40 Z`} /><path d={`M${line}`} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Row({ media, stats }: { media: Media; stats: VideoStats | undefined }) {
  const views = stats?.views ?? 0;
  return (
    <a className="video-row" href={`#/videos/${media.id}`}>
      <Thumb config={playable(media)} />
      <span className="video-name">
        <strong>{media.title}</strong>
        {stats && views > 0 && <span>{views} {views === 1 ? 'weergave' : 'weergaven'}, gemiddeld {Math.round(stats.averagePercent)}% bekeken</span>}
      </span>
      {stats && views > 0
        ? <span className="watch"><WatchLine stats={stats} /><span><b>{Math.round(((stats.retention.at(-1) ?? 0) / views) * 100)}%</b> kijkt uit</span></span>
        : <span className="watch" data-empty>Nog niet bekeken</span>}
      <span className="video-state"><span>{media.published ? 'Gepubliceerd' : 'Concept'}</span><small>{SERVICES[parseSource(media.config.src).type]}</small></span>
      {media.protected
        ? <span className="locked"><Icon name="beveiliging" />Kopieerslot</span>
        : <span className="unlocked"><Icon name="open" />Niet beveiligd</span>}
    </a>
  );
}

export function Videos() {
  const { data, error, reload } = useLoad(load);
  const [query, setQuery] = useState('');
  const shown = data?.media.filter((item) => item.title.toLowerCase().includes(query.trim().toLowerCase())) ?? [];
  return (
    <main className="page">
      <header className="page-head">
        <h1>Video's</h1>
        {data && data.media.length > 6 && <label className="search"><Icon name="zoek" /><input type="search" aria-label="Zoek op titel" placeholder="Zoek op titel" value={query} onChange={(event) => setQuery(event.currentTarget.value)} /></label>}
        <a className="primary" href="#/videos/nieuw">Video toevoegen</a>
      </header>
      {!data ? <Pending error={error} onRetry={reload} /> : data.media.length === 0
        ? <div className="empty"><h2>Nog geen video's</h2><p>Plak een link van Cloudflare, YouTube, Loom of Vimeo. Daarna kies je hoe de speler eruitziet en waar hij komt te staan.</p><a className="primary" href="#/videos/nieuw">Eerste video toevoegen</a></div>
        : (
          <>
            {shown.length === 0 && <p>Geen video met deze titel.</p>}
            <ul className="video-list">
              {shown.map((item) => <li key={item.id}><Row media={item} stats={data.stats.get(item.id)} /></li>)}
            </ul>
          </>
        )}
    </main>
  );
}
