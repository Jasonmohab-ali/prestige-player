import { useMemo, useState } from 'react';
import { formatTime, VideoReport, type ViewPlatform } from '../src';
import { api, useLoad, type DayViews } from './api';
import { DayChart } from './DayChart';
import { barsOf, viewsOn } from './days';
import { Choice, Pending } from './ui';

const PERIODS = { 7: '7 days', 30: '30 days', 90: '90 days', 0: 'All' };
const PLATFORMS = { web: 'Websites', ios: 'iPhone and iPad', android: 'Android' } satisfies Record<ViewPlatform, string>;
type Where = ViewPlatform | 'all';

const today = () => new Date().toISOString().slice(0, 10);

export function Stats() {
  const [days, setDays] = useState(30);
  const [where, setWhere] = useState<Where>('all');
  const from = useMemo(() => (days ? new Date(Date.now() - (days - 1) * 86_400_000).toISOString().slice(0, 10) : null), [days]);
  const loadDays = useMemo(() => (signal: AbortSignal) => api.days(from, signal), [from]);
  const { data, error, reload } = useLoad(loadDays);
  return (
    <main className="page">
      <header className="page-head"><h1>Analytics</h1></header>
      <div className="stats-filters">
        <Choice label="Period" value={String(days)} options={Object.fromEntries(Object.entries(PERIODS))} onChange={(value) => setDays(Number(value))} />
        <Choice label="Watched on" value={where} options={{ all: 'Everything', ...PLATFORMS }} onChange={(value) => setWhere(value as Where)} />
      </div>
      {data
        ? <Views rows={data} from={from} where={where} />
        : <Pending error={error} onRetry={reload} />}
    </main>
  );
}

function Views({ rows, from, where }: { rows: DayViews[]; from: string | null; where: Where }) {
  const platform = where === 'all' ? null : where;
  const load = useMemo(() => (signal: AbortSignal) => api.stats(from, platform, signal), [from, platform]);
  const { data, error, reload } = useLoad(load);
  const [selected, setSelected] = useState<string | null>(null);
  const bars = useMemo(() => barsOf(rows, platform, from, today()), [rows, platform, from]);
  const count = (only: ViewPlatform) => rows.reduce((sum, row) => sum + viewsOn(row, only), 0);
  const split = Object.entries(PLATFORMS).map(([name, label]) => `${label} ${count(name as ViewPlatform)}`).join(', ');

  if (rows.length === 0) return <div className="empty"><h2>No views in this period yet</h2><p>As soon as someone plays a video on your website or in your app, you will see how long they watched and where viewers drop off.</p></div>;
  if (!data) return <Pending error={error} onRetry={reload} />;
  const current = data.find((item) => item.videoId === selected) ?? data[0];
  return (
    <>
      <DayChart bars={bars} where={platform ? PLATFORMS[platform] : split} />
      {current ? (
        <>
          <VideoReport stats={current} />
          <table>
            <thead><tr><th scope="col">Video</th><th scope="col">Views</th><th scope="col">Average watched</th><th scope="col">Watch time</th></tr></thead>
            <tbody>
              {data.map((item) => (
                <tr key={item.videoId} data-current={item === current || undefined}>
                  <th scope="row"><button type="button" className="link" aria-pressed={item === current} onClick={() => setSelected(item.videoId)}>{item.title ?? item.videoId}</button></th>
                  <td>{item.views}</td><td>{Math.round(item.averagePercent)}%</td><td>{formatTime(item.secondsWatched)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : <p>Nobody watched on this platform in this period.</p>}
    </>
  );
}
