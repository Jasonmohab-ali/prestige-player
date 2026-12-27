import { describe, expect, it } from 'vitest';
import { mergePresets } from '../../src/core/presets';
import { parseTimes, sessionStart, upcomingSessions } from '../../src/core/schedule';
import type { WebinarConfig } from '../../src/core/types';

const webinar = (changes: Partial<WebinarConfig>): WebinarConfig => mergePresets({ webinar: { enabled: true, timeZone: 'Europe/Amsterdam', times: '19:30', ...changes } }).webinar;
const starts = (changes: Partial<WebinarConfig>, now: string) => upcomingSessions(webinar(changes), Date.parse(now)).map(({ start }) => new Date(start).toISOString());

describe('schedule', () => {
  it('reads start times and refuses anything else', () => {
    expect(parseTimes('10:00, 19.30;8:05')).toEqual([600, 1170, 485]);
    expect(parseTimes('')).toEqual([]);
    expect(parseTimes('25:00')).toBeNull();
    expect(parseTimes('half past ten')).toBeNull();
  });

  it('gives the sessions in the time zone of the owner, in order and without the ones that passed', () => {
    expect(starts({ times: '19:30, 10:00', daysAhead: 1 }, '2027-01-04T10:00:00Z')).toEqual(['2027-01-04T18:30:00.000Z', '2027-01-05T09:00:00.000Z', '2027-01-05T18:30:00.000Z']);
  });

  it('keeps the time on the clock when summer time begins', () => {
    expect(starts({ daysAhead: 1 }, '2027-03-27T12:00:00Z')).toEqual(['2027-03-27T18:30:00.000Z', '2027-03-28T17:30:00.000Z']);
  });

  it('uses the date in that time zone, also around midnight', () => {
    expect(starts({ timeZone: 'Asia/Tokyo', times: '09:00', daysAhead: 0 }, '2027-01-04T16:00:00Z')).toEqual(['2027-01-05T00:00:00.000Z']);
  });

  it('only offers the chosen days', () => {
    expect(starts({ weekdays: [7], daysAhead: 7 }, '2027-01-04T10:00:00Z')).toEqual(['2027-01-10T18:30:00.000Z']);
  });

  it('offers the next quarter of an hour once, with time to get ready', () => {
    const sessions = (now: string, times = '') => upcomingSessions(webinar({ soon: true, times, daysAhead: 0 }), Date.parse(now)).map(({ start, soon }) => [new Date(start).toISOString().slice(11, 16), soon]);
    expect(sessions('2027-01-04T18:05:00Z')).toEqual([['18:15', true]]);
    expect(sessions('2027-01-04T18:14:00Z', '19:30')).toEqual([['18:30', true]]);
  });

  it('takes the start of the viewer only when viewers have one of their own', () => {
    const [own, shared] = ['2027-01-05T09:00:00.000Z', '2027-01-04T18:30:00.000Z'];
    const registration = { email: 'guest@example.com', startsAt: own };
    expect(sessionStart(webinar({ startsAt: shared }), registration)).toBe(Date.parse(shared));
    expect(sessionStart(webinar({ schedule: 'choice', startsAt: shared }), registration)).toBe(Date.parse(own));
    expect(sessionStart(webinar({ live: true }), registration)).toBe(Date.parse(own));
    expect(sessionStart(webinar({ schedule: 'choice' }), null)).toBeNull();
  });
});
