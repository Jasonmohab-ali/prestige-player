import { useMemo, useState } from 'react';
import { formatTime, VideoReport } from '../src';
import { api, useLoad } from './api';
import { Choice, Pending } from './ui';

const PERIODS = { 7: '7 dagen', 30: '30 dagen', 90: '90 dagen', 0: 'Alles' };

export function Stats() {
  const [days, setDays] = useState(30);
  return (
    <main className="page">
      <header className="page-head"><h1>Kijkcijfers</h1><Choice label="Periode" value={String(days)} options={Object.fromEntries(Object.entries(PERIODS))} onChange={(value) => setDays(Number(value))} /></header>
      <Period key={days} days={days} />
    </main>
  );
}

function Period({ days }: { days: number }) {
  const load = useMemo(() => {
    const from = days ? new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10) : null;
    return (signal: AbortSignal) => api.stats(from, signal);
  }, [days]);
  const { data, error, reload } = useLoad(load);
  const [selected, setSelected] = useState<string | null>(null);
  if (!data) return <Pending error={error} onRetry={reload} />;
  if (data.length === 0) return <div className="empty"><h2>Nog geen weergaven in deze periode</h2><p>Zodra iemand een video afspeelt op je website, zie je hier hoe lang er gekeken is en waar kijkers afhaken.</p></div>;
  const current = data.find((item) => item.videoId === selected) ?? data[0]!;
  return (
    <>
      <VideoReport stats={current} />
      <table>
        <thead><tr><th scope="col">Video</th><th scope="col">Weergaven</th><th scope="col">Gemiddeld bekeken</th><th scope="col">Kijktijd</th></tr></thead>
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
  );
}
