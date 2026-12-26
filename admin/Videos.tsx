import { useState } from 'react';
import { parseSource, type SourceType, type VideoStats } from '../src';
import { api, playable, useLoad, type Media } from './api';
import { Icon } from './icons';
import { Pending, Status, Thumb } from './ui';

export const SERVICES: Record<SourceType, string> = {
  cloudflare: 'Cloudflare', youtube: 'YouTube', vimeo: 'Vimeo', loom: 'Loom', hls: 'HLS-stream', file: 'Videobestand', audio: 'Audio', protected: 'Beveiligde video',
};
const load = async (signal: AbortSignal) => {
  const [media, stats] = await Promise.all([api.media(signal), api.stats(null, signal)]);
  return { media, stats: new Map(stats.map((item) => [item.videoId, item])) };
};

/** Kijkersverloop over de onderrand van de poster: hoe hoger de lijn, hoe meer kijkers er nog zijn. */
function WatchLine({ stats }: { stats: VideoStats }) {
  const line = stats.retention.map((count, percent) => `${percent},${40 - Math.min(1, count / stats.views) * 34}`).join(' L');
  return (
    <svg className="watch-line" viewBox="0 0 99 40" preserveAspectRatio="none" aria-hidden="true">
      <path d={`M0,40 L${line} L99,40 Z`} /><path d={`M${line}`} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function summary(stats: VideoStats | undefined): string {
  if (!stats?.views) return 'Nog niet bekeken';
  return `${stats.views} ${stats.views === 1 ? 'weergave' : 'weergaven'}, gemiddeld ${Math.round(stats.averagePercent)}% bekeken`;
}

function Poster({ media, stats, large }: { media: Media; stats: VideoStats | undefined; large: boolean }) {
  return (
    <a className="poster" href={`#/videos/${media.id}`}>
      <Thumb config={playable(media)} large={large}>{stats && stats.views > 0 && <WatchLine stats={stats} />}</Thumb>
      <strong>{media.title}</strong>
      <span className="poster-facts">{summary(stats)}</span>
      <span className="poster-state">
        <Status media={media} />
        <span>{SERVICES[parseSource(media.config.src).type]}</span>
        {media.protected && <span className="locked"><Icon name="beveiliging" />Kopieerslot</span>}
      </span>
    </a>
  );
}

export function Videos() {
  const { data, error, reload } = useLoad(load);
  const [query, setQuery] = useState('');
  const shown = data?.media.filter((item) => item.title.toLowerCase().includes(query.trim().toLowerCase())) ?? [];
  const featured = shown.length > 2;
  return (
    <main className="page">
      <header className="page-head">
        <h1>Video's</h1>
        {data && data.media.length > 6 && <input className="search" type="search" aria-label="Zoek op titel" placeholder="Zoek op titel" value={query} onChange={(event) => setQuery(event.currentTarget.value)} />}
        <a className="primary" href="#/videos/nieuw">Video toevoegen</a>
      </header>
      {!data ? <Pending error={error} onRetry={reload} /> : data.media.length === 0
        ? <div className="empty"><h2>Nog geen video's</h2><p>Plak een link van Cloudflare, YouTube, Loom of Vimeo. Daarna kies je hoe de speler eruitziet en waar hij komt te staan.</p><a className="primary" href="#/videos/nieuw">Eerste video toevoegen</a></div>
        : (
          <>
            {shown.length === 0 && <p>Geen video met deze titel.</p>}
            <ul className="wall" data-featured={featured || undefined}>
              {shown.map((item, index) => <li key={item.id}><Poster media={item} stats={data.stats.get(item.id)} large={featured && index === 0} /></li>)}
            </ul>
          </>
        )}
    </main>
  );
}
