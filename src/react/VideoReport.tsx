import { formatTime } from '../core/time';

export interface VideoStats {
  videoId: string;
  title: string | null;
  views: number;
  secondsWatched: number;
  duration: number;
  averagePercent: number;
  /** Per procent van de video het aantal kijkers. */
  retention: number[];
}

/** Grootste daling binnen vijf procent van de video. */
export function biggestDrop(retention: number[]): { percent: number; lost: number } | null {
  let result: { percent: number; lost: number } | null = null;
  for (let percent = 5; percent < retention.length; percent += 1) {
    const lost = retention[percent - 5]! - retention[percent]!;
    if (lost > 0 && lost > (result?.lost ?? 0)) result = { percent, lost };
  }
  return result;
}

/** Kijkcijfers van één video, met de lijn die laat zien waar kijkers afhaken. */
export function VideoReport({ stats }: { stats: VideoStats }) {
  const name = stats.title ?? stats.videoId;
  if (stats.views === 0) return <p className="pp-report">Nog geen kijkers voor {name}.</p>;
  const drop = biggestDrop(stats.retention);
  const share = (count: number) => Math.min(100, (count / stats.views) * 100);
  const line = stats.retention.map((count, percent) => `${percent},${100 - share(count)}`).join(' L');
  const at = (percent: number) => formatTime((percent / 100) * stats.duration);
  const summary = drop
    ? `Grootste daling rond ${at(drop.percent)}: ${drop.lost} van de ${stats.views} weergaven stopt of spoelt daar door.`
    : 'Er is geen duidelijk punt waar kijkers afhaken.';
  return (
    <figure className="pp-report">
      <figcaption><strong>{name}</strong><span>{summary}</span></figcaption>
      <dl>
        <div><dt>Weergaven</dt><dd>{stats.views}</dd></div>
        <div><dt>Gemiddeld bekeken</dt><dd>{Math.round(stats.averagePercent)}%</dd></div>
        <div><dt>Totale kijktijd</dt><dd>{formatTime(stats.secondsWatched)}</dd></div>
      </dl>
      <div className="pp-chart">
        <span className="pp-axis">100%</span>
        <svg viewBox="0 0 99 100" preserveAspectRatio="none" role="img" aria-label={`Kijkersverloop. ${summary}`}>
          <path className="pp-area" d={`M0,100 L${line} L99,100 Z`} />
          <path className="pp-line" d={`M${line}`} vectorEffect="non-scaling-stroke" />
        </svg>
        <span className="pp-axis pp-axis-x"><span>0:00</span><span>{at(50)}</span><span>{at(100)}</span></span>
      </div>
    </figure>
  );
}
