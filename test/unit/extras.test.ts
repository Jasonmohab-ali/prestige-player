import { describe, expect, it } from 'vitest';
import { popularityLevels, popularityPath } from '../../src/core/popularity';
import { parseThumbnails, thumbnailAt } from '../../src/core/thumbnails';

describe('pictures on the timeline', () => {
  const file = [
    'WEBVTT', '', '00:00.000 --> 00:05.000', 'sheet.jpg#xywh=0,0,160,90', '', '00:05.000 --> 00:10.000', '/img/sheet.jpg#xywh=pixel:160,0,160,90', '',
    '00:12.000 --> 00:15.000', 'https://cdn.example.com/single.jpg?a=1&b=2', '', '00:15.000 --> 00:20.000', 'javascript:alert(1)', '',
  ].join('\n');
  const list = parseThumbnails(file, 'https://example.com/video/thumbs.vtt');

  it('reads parts of a sheet and loose pictures, with links from the address of the file', () => {
    expect(list.map(({ url, crop }) => ({ url, crop }))).toEqual([
      { url: 'https://example.com/video/sheet.jpg', crop: { x: 0, y: 0, width: 160, height: 90 } },
      { url: 'https://example.com/img/sheet.jpg', crop: { x: 160, y: 0, width: 160, height: 90 } },
      { url: 'https://cdn.example.com/single.jpg?a=1&b=2', crop: undefined },
    ]);
  });
  it('finds the picture for a moment and bridges holes', () => {
    expect(thumbnailAt(list, 7)?.crop?.x).toBe(160);
    expect(thumbnailAt(list, 11)?.crop?.x).toBe(160);
    expect(thumbnailAt(list, 99)?.url).toContain('single.jpg');
    expect(thumbnailAt([], 3)).toBeUndefined();
  });
});

describe('most watched parts', () => {
  it('turns counts into heights with the busiest part at the top', () => {
    const levels = popularityLevels([10, 10, 10, 50, 50, 50, 20, 20, 20])!;
    expect(Math.max(...levels)).toBe(1);
    expect(levels.indexOf(1)).toBe(4);
    expect(Math.min(...levels)).toBeGreaterThan(0);
  });
  it.each([[undefined], [[]], [[1, 2]], [[5, 5, 5, 5]], [[0, 0, 0, 0]], [[1, Number.NaN, 3]], [[-1, 2, 3]]])('shows nothing for %j', (values) => {
    expect(popularityLevels(values)).toBeNull();
  });
  it('draws one closed shape across the whole width', () => {
    const path = popularityPath([0.2, 1, 0.4]);
    expect(path).toMatch(/^M0 100V80Q.* 1000 60V100Z$/);
    expect(path).not.toContain('NaN');
  });
});
