import { describe, expect, it } from 'vitest';
import { lanes } from '../../admin/Timeline';

const moment = (id: string, from: number, to?: number) => ({ id, label: id, group: 'Overlays' as const, from, ...(to !== undefined && { to }) });
const ids = (...moments: Parameters<typeof lanes>[0]) => lanes(moments).map((row) => row.map(({ id }) => id));

describe('rows in the timeline', () => {
  it('puts consecutive moments on the same row, in order of time', () => {
    expect(ids(moment('later', 60, 90), moment('eerst', 0, 40))).toEqual([['eerst', 'later']]);
  });

  it('gives moments that are visible at the same time their own row', () => {
    expect(ids(moment('a', 0, 50), moment('b', 30, 80), moment('c', 55, 90))).toEqual([['a', 'c'], ['b']]);
  });

  it('keeps short moments close together and at the end readable', () => {
    expect(ids(moment('a', 98), moment('b', 100))).toEqual([['a'], ['b']]);
  });
});
