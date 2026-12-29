import { useState, type KeyboardEvent } from 'react';
import type { Bar } from './days';

const format = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const dateOf = (day: string) => format.format(Date.parse(day));
const nameOf = ({ day, until }: Bar) => (day === until ? dateOf(day) : `${dateOf(day)} to ${dateOf(until)}`);
const count = (views: number) => `${views} ${views === 1 ? 'view' : 'views'}`;

/** Views over time. Point at a bar, or move with the arrow keys, to read it. */
export function DayChart({ bars, where }: { bars: Bar[]; where: string }) {
  const [current, setCurrent] = useState<number | null>(null);
  const most = Math.max(...bars.map((bar) => bar.views));
  const total = bars.reduce((sum, bar) => sum + bar.views, 0);
  const weekly = bars.some((bar) => bar.day !== bar.until);
  const pointed = current === null ? undefined : bars[current];
  const place = ((current ?? 0) + 0.5) / bars.length;

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    setCurrent(Math.min(bars.length - 1, Math.max(0, (current ?? bars.length - (step > 0 ? 2 : 0)) + step)));
  };
  return (
    <figure className="days">
      <figcaption><strong>{count(total)}</strong><small>{where}, {weekly ? 'per week' : 'per day'}</small></figcaption>
      <div className="days-plot" role="group" tabIndex={0} aria-label={`Views ${weekly ? 'per week' : 'per day'}. Use the arrow keys to read each bar.`}
        onKeyDown={onKeyDown} onBlur={() => setCurrent(null)} onPointerLeave={() => setCurrent(null)}>
        {most > 0 && <span className="days-top">{most}</span>}
        {bars.map((bar, index) => (
          <div key={bar.day} data-current={index === current || undefined} onPointerEnter={() => setCurrent(index)}>
            {bar.views > 0 && <i style={{ height: `${(bar.views / most) * 100}%` }} />}
          </div>
        ))}
        {pointed && (
          <span className="days-tip" style={{ left: `${place * 100}%`, translate: `${-place * 100}% 0` }}><b>{count(pointed.views)}</b> {nameOf(pointed)}</span>
        )}
      </div>
      <div className="days-axis" aria-hidden="true"><span>{dateOf(bars[0]!.day)}</span><span>{dateOf(bars.at(-1)!.until)}</span></div>
      <span className="pp-sr" aria-live="polite">{pointed && `${nameOf(pointed)}: ${count(pointed.views)}`}</span>
      <details>
        <summary>Show as a table</summary>
        <table>
          <thead><tr><th scope="col">{weekly ? 'Week' : 'Day'}</th><th scope="col">Views</th></tr></thead>
          <tbody>{bars.filter((bar) => bar.views > 0).map((bar) => <tr key={bar.day}><th scope="row">{nameOf(bar)}</th><td>{bar.views}</td></tr>)}</tbody>
        </table>
      </details>
    </figure>
  );
}
