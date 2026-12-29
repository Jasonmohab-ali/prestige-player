import { useState } from 'react';
import { parseSource, type SourceType, type VideoStats } from '../src';
import { api, playable, useLoad, type Media } from './api';
import { Icon } from './icons';
import { Pending, Thumb } from './ui';

export const SERVICES: Record<SourceType, string> = {
  cloudflare: 'Cloudflare', youtube: 'YouTube', vimeo: 'Vimeo', loom: 'Loom', hls: 'HLS stream', file: 'Video file', audio: 'Audio', protected: 'Protected video',
};
const load = async (signal: AbortSignal) => {
  const [media, stats] = await Promise.all([api.media(signal), api.stats(null, null, signal)]);
  return { media, stats: new Map(stats.map((item) => [item.videoId, item])) };
};

/** How many viewers are left at each moment, from start (left) to end (right). */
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
        {stats && views > 0 && <span>{views} {views === 1 ? 'view' : 'views'}, on average {Math.round(stats.averagePercent)}% watched</span>}
      </span>
      {stats && views > 0
        ? <span className="watch"><WatchLine stats={stats} /><span><b>{Math.round(((stats.retention.at(-1) ?? 0) / views) * 100)}%</b> finish</span></span>
        : <span className="watch" data-empty>Not watched yet</span>}
      <span className="video-state"><span>{media.published ? 'Published' : 'Draft'}</span><small>{SERVICES[parseSource(media.config.src).type]}</small></span>
      {media.protected
        ? <span className="locked"><Icon name="security" />Copy lock</span>
        : <span className="unlocked"><Icon name="open" />Not protected</span>}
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
        <h1>Videos</h1>
        {data && data.media.length > 6 && <label className="search"><Icon name="search" /><input type="search" aria-label="Search by title" placeholder="Search by title" value={query} onChange={(event) => setQuery(event.currentTarget.value)} /></label>}
        <a className="primary" href="#/videos/new">Add video</a>
      </header>
      {!data ? <Pending error={error} onRetry={reload} /> : data.media.length === 0
        ? <div className="empty"><h2>No videos yet</h2><p>Paste a link from Cloudflare, YouTube, Loom or Vimeo. Then choose what the player looks like and where it goes.</p><a className="primary" href="#/videos/new">Add your first video</a></div>
        : (
          <>
            {shown.length === 0 && <p>No video with this title.</p>}
            <ul className="video-list">
              {shown.map((item) => <li key={item.id}><Row media={item} stats={data.stats.get(item.id)} /></li>)}
            </ul>
          </>
        )}
    </main>
  );
}
