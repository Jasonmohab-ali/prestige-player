import type { ViewPlatform } from '../src';
import type { DayViews } from './api';

export interface Bar {
  /** First day of the bar, as 2027-01-31. */
  day: string;
  /** Last day of the bar; the same day unless a bar counts a week. */
  until: string;
  views: number;
}

const DAY = 86_400_000;
/** More bars than this become too thin to read, so a bar then counts a week. */
const MOST_BARS = 92;

const toDay = (time: number) => new Date(time).toISOString().slice(0, 10);

export const viewsOn = (row: DayViews, platform: ViewPlatform | null) => (platform ? row[platform] : row.web + row.ios + row.android);

/** Fills in the days without views, from the start of the period or else from the first view. */
export function barsOf(rows: DayViews[], platform: ViewPlatform | null, from: string | null, today: string): Bar[] {
  const first = from ?? rows[0]?.day ?? today;
  const [start, end] = [Date.parse(first), Date.parse(today)];
  const views = new Map(rows.map((row) => [row.day, viewsOn(row, platform)]));
  const step = (end - start) / DAY >= MOST_BARS ? 7 : 1;
  const bars: Bar[] = [];
  for (let time = start; time <= end; time += step * DAY) {
    const days = Array.from({ length: step }, (_, index) => time + index * DAY).filter((day) => day <= end).map(toDay);
    bars.push({ day: days[0]!, until: days.at(-1)!, views: days.reduce((sum, day) => sum + (views.get(day) ?? 0), 0) });
  }
  return bars;
}
