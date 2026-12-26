import { describe, expect, it } from 'vitest';
import { lanes } from '../../admin/Timeline';

const moment = (id: string, from: number, to?: number) => ({ id, label: id, group: 'Lagen' as const, from, ...(to !== undefined && { to }) });
const ids = (...moments: Parameters<typeof lanes>[0]) => lanes(moments).map((row) => row.map(({ id }) => id));

describe('regels in de tijdlijn', () => {
  it('zet momenten na elkaar op dezelfde regel, op volgorde van tijd', () => {
    expect(ids(moment('later', 60, 90), moment('eerst', 0, 40))).toEqual([['eerst', 'later']]);
  });

  it('geeft momenten die tegelijk in beeld zijn elk een regel', () => {
    expect(ids(moment('a', 0, 50), moment('b', 30, 80), moment('c', 55, 90))).toEqual([['a', 'c'], ['b']]);
  });

  it('houdt korte momenten vlak na elkaar en aan het einde leesbaar', () => {
    expect(ids(moment('a', 98), moment('b', 100))).toEqual([['a'], ['b']]);
  });
});
