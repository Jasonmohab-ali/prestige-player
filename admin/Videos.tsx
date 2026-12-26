import { useState } from 'react';
import { parseSource, type SourceType, type VideoStats } from '../src';
import { api, useLoad } from './api';
import { Pending, Thumb } from './ui';

const SERVICES: Record<SourceType, string> = { cloudflare: 'Cloudflare', youtube: 'YouTube', vimeo: 'Vimeo', loom: 'Loom', hls: 'HLS-stream', file: 'Videobestand', audio: 'Audio' };
const load = async (signal: AbortSignal) => {
  const [media, stats] = await Promise.all([api.media(signal), api.stats(null, signal)]);
  return { media, stats };
};
const viewsOf = (stats: VideoStats[], id: string) => stats.find((item) => item.videoId === id)?.views ?? 0;

export function Videos() {
  const { data, error, reload } = useLoad(load);
  const [query, setQuery] = useState('');
  const shown = data?.media.filter((item) => item.title.toLowerCase().includes(query.trim().toLowerCase())) ?? [];
  return (
    <main className="page">
      <header className="page-head"><h1>Video's</h1><a className="primary" href="#/videos/nieuw">Video toevoegen</a></header>
      {!data ? <Pending error={error} onRetry={reload} /> : data.media.length === 0
        ? <div className="empty"><h2>Nog geen video's</h2><p>Plak een link van Cloudflare, YouTube, Loom of Vimeo. Daarna kies je hoe de speler eruitziet en waar hij komt te staan.</p><a className="primary" href="#/videos/nieuw">Eerste video toevoegen</a></div>
        : (
          <>
            {data.media.length > 6 && <input className="search" type="search" aria-label="Zoek op titel" placeholder="Zoek op titel" value={query} onChange={(event) => setQuery(event.currentTarget.value)} />}
            {shown.length === 0 && <p>Geen video met deze titel.</p>}
            <ul className="videos">
              {shown.map((item) => (
                <li key={item.id}>
                  <a href={`#/videos/${item.id}`}>
                    <Thumb config={item.config} />
                    <span className="video-name"><strong>{item.title}</strong><span>{SERVICES[parseSource(item.config.src).type]}</span></span>
                    <span className="video-views">{viewsOf(data.stats, item.id)} weergaven</span>
                    <span className="status" data-on={item.published || undefined}>{item.published ? (item.private ? 'Afgeschermd' : 'Gepubliceerd') : 'Concept'}</span>
                  </a>
                </li>
              ))}
            </ul>
          </>
        )}
    </main>
  );
}
