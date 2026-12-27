import type { Registration, WebinarConfig } from './types';

const MINUTE = 60_000;
const DAY = 86_400_000;
const QUARTER = 15 * MINUTE;
/** Time to read the page and turn on the sound before a session that starts soon. */
const HEAD_START = 2 * MINUTE;

/** Gives the time on the clock in a time zone, written as if it were UTC. An unknown zone counts as UTC. */
function clockIn(timeZone: string): (time: number) => number {
  const options = { hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' } as const;
  if (!isTimeZone(timeZone)) return (time) => time;
  const format = new Intl.DateTimeFormat('en-US', { ...options, timeZone });
  return (time) => {
    const parts = Object.fromEntries(format.formatToParts(time).map(({ type, value }) => [type, Number(value)]));
    return Date.UTC(parts.year!, parts.month! - 1, parts.day, parts.hour, parts.minute, parts.second);
  };
}

/** Moment at which that clock shows `wall`. */
function momentOf(wall: number, clock: (time: number) => number): number {
  const guess = wall - (clock(wall) - wall);
  // Around a change to or from summer time the first guess can use the wrong offset.
  return wall - (clock(guess) - guess);
}

/** Reads "10:00, 19:30" as minutes after midnight. Null when a part is not a time. */
export function parseTimes(text: string): number[] | null {
  const parts = text.split(/[,;\s]+/).filter(Boolean);
  const times = parts.map((part) => {
    const match = /^([01]?\d|2[0-3])[:.]([0-5]\d)$/.exec(part);
    return match ? Number(match[1]) * 60 + Number(match[2]) : null;
  });
  return times.includes(null) ? null : (times as number[]);
}

export function isTimeZone(timeZone: string): boolean {
  try {
    return Boolean(new Intl.DateTimeFormat('en-US', { timeZone }));
  } catch {
    return false;
  }
}

/** Time zone of the device. */
export const ownTimeZone = (): string => new Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Number of the day in a time zone, to compare days with each other. */
export const dayIn = (time: number, timeZone: string): number => Math.floor(clockIn(timeZone)(time) / DAY);

/** Readable name of a time zone, such as "New York". */
export const cityOf = (timeZone: string): string => timeZone.split('/').slice(1).reverse().join(', ').replace(/_/g, ' ') || timeZone;

/** The same with the difference to UTC at that moment, such as "New York (GMT-5)". */
export function timeZoneName(timeZone: string, at = Date.now()): string {
  const offset = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'shortOffset' }).formatToParts(at).find(({ type }) => type === 'timeZoneName')?.value;
  const city = cityOf(timeZone);
  return offset && offset !== city ? `${city} (${offset})` : city;
}

/** All time zones the browser knows, per part of the world. `include` is in the list in any case. */
export function timeZones(include: string): Array<{ area: string; zones: string[] }> {
  const areas = new Map<string, string[]>();
  for (const zone of [...new Set([...Intl.supportedValuesOf('timeZone'), 'UTC', include])].sort()) {
    const area = zone.includes('/') ? zone.split('/')[0]! : 'UTC';
    areas.set(area, [...(areas.get(area) ?? []), zone]);
  }
  return [...areas].map(([area, zones]) => ({ area, zones }));
}

export interface Session {
  /** Start in milliseconds. */
  start: number;
  /** The next quarter of an hour instead of a fixed time. */
  soon: boolean;
}

type Schedule = Pick<WebinarConfig, 'times' | 'weekdays' | 'timeZone' | 'daysAhead' | 'soon'>;

/** Upcoming sessions a viewer can choose from, earliest first. */
export function upcomingSessions({ times, weekdays, timeZone, daysAhead, soon }: Schedule, now = Date.now()): Session[] {
  const clock = clockIn(timeZone);
  const today = Math.floor(clock(now) / DAY) * DAY;
  const starts = new Set<number>();
  for (let day = 0; day <= daysAhead; day += 1) {
    const date = today + day * DAY;
    // Monday is 1 and Sunday 7.
    if (!weekdays.includes(new Date(date).getUTCDay() || 7)) continue;
    for (const time of parseTimes(times) ?? []) starts.add(momentOf(date + time * MINUTE, clock));
  }
  const next = Math.ceil((now + HEAD_START) / QUARTER) * QUARTER;
  const sessions = [...starts].filter((start) => start > now && !(soon && start === next)).map((start): Session => ({ start, soon: false }));
  return [...(soon ? [{ start: next, soon: true }] : []), ...sessions].sort((a, b) => a.start - b.start);
}

const toTime = (startsAt: string | undefined): number | null => {
  const time = startsAt ? Date.parse(startsAt) : NaN;
  return Number.isNaN(time) ? null : time;
};

/** Whether each viewer has a start of their own instead of one date for everybody. */
export const hasOwnStart = ({ schedule, startsAt, live }: Pick<WebinarConfig, 'schedule' | 'startsAt' | 'live'>): boolean =>
  schedule === 'choice' || (live && toTime(startsAt) === null);

/** Start of the webinar for this viewer in milliseconds, or null when there is none (yet). */
export function sessionStart(webinar: WebinarConfig, registration: Registration | null): number | null {
  return toTime(hasOwnStart(webinar) ? registration?.startsAt : webinar.startsAt);
}
