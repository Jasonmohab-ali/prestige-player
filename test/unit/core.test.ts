import { broadcastPhase, readStatus } from '../../src/core/broadcast';
import { calendarFile } from '../../src/core/calendar';
import { describe, expect, it } from 'vitest';
import { parseCaptions, searchCues } from '../../src/core/captions';
import { mergePresets, resolvePreset } from '../../src/core/presets';
import { parseSource } from '../../src/core/source';
import { readableOn, standsOut, styleVariables } from '../../src/core/style';
import { formatTime, parseTime } from '../../src/core/time';
import { WatchTracker } from '../../src/core/watch-tracker';
import { videoSchema } from '../../src/react/VideoSchema';

describe('parseSource', () => {
  const cf = 'b236bde30eb07b9d01318940e5fc3eda';
  it.each([
    [cf, { type: 'cloudflare', id: cf }],
    [`https://customer-abc123.cloudflarestream.com/${cf}/iframe`, { type: 'cloudflare', id: cf, customerCode: 'abc123' }],
    [`https://iframe.videodelivery.net/${cf}`, { type: 'cloudflare', id: cf }],
    ['https://www.youtube.com/watch?v=aqz-KE-bpKQ&t=30', { type: 'youtube', id: 'aqz-KE-bpKQ' }],
    ['https://youtu.be/aqz-KE-bpKQ?si=x', { type: 'youtube', id: 'aqz-KE-bpKQ' }],
    ['https://youtube.com/shorts/aqz-KE-bpKQ', { type: 'youtube', id: 'aqz-KE-bpKQ' }],
    ['https://www.loom.com/share/09b1aa507cb846138847bf8e98b56a71?sid=1', { type: 'loom', id: '09b1aa507cb846138847bf8e98b56a71' }],
    ['https://www.loom.com/share/My-lesson-09b1aa507cb846138847bf8e98b56a71', { type: 'loom', id: '09b1aa507cb846138847bf8e98b56a71' }],
    ['https://vimeo.com/76979871/abc123', { type: 'vimeo', id: '76979871', hash: 'abc123' }],
    ['https://cdn.example/movie.m3u8?token=1', { type: 'hls', id: 'https://cdn.example/movie.m3u8?token=1' }],
    ['/audio/podcast.mp3', { type: 'audio', id: '/audio/podcast.mp3' }],
    ['/video/film.mp4', { type: 'file', id: '/video/film.mp4' }],
  ])('recognizes %s', (input, expected) => expect(parseSource(input)).toEqual(expected));

  it.each(['javascript:alert(1)', 'https://www.youtube.com/@channel', 'https://www.loom.com/looms'])('refuses %s', (input) => {
    expect(() => parseSource(input)).toThrow();
  });
  it('is not fooled by a fake domain', () => {
    expect(parseSource('https://notyoutube.com/watch?v=aqz-KE-bpKQ').type).toBe('file');
  });
});

describe('tijd', () => {
  it.each([['1:20', 80], ['1:02:03', 3723], ['00:01.500', 1.5], ['00:01,500', 1.5], [12, 12], ['abc', null], [-1, null]])('%s becomes %s', (input, seconds) => {
    expect(parseTime(input)).toBe(seconds);
  });
  it('shows hours only when needed', () => {
    expect(formatTime(75)).toBe('1:15');
    expect(formatTime(3723)).toBe('1:02:03');
  });
});

describe('captions', () => {
  const cues = parseCaptions(`\uFEFFWEBVTT\r\n\r\n1\r\n00:01.000 --> 00:03.000 align:start\r\n<v Jan>Welcome to the course &amp; have fun</v>\r\n\r\n00:04.000 --> 00:06.000\r\nWe start with coffee`);
  it('reads VTT without markup', () => {
    expect(cues).toEqual([
      { start: 1, end: 3, text: 'Welcome to the course & have fun' },
      { start: 4, end: 6, text: 'We start with coffee' },
    ]);
  });
  it('reads SRT', () => {
    expect(parseCaptions('1\n00:00:01,000 --> 00:00:02,500\nHello')).toEqual([{ start: 1, end: 2.5, text: 'Hello' }]);
  });
  it('finds a word with a typo, but not just anything', () => {
    const options = { minLength: 2, threshold: 0.3 };
    expect(searchCues(cues, 'cofee', options).map((cue) => cue.start)).toEqual([4]);
    expect(searchCues(cues, 'invoice', options)).toEqual([]);
    expect(searchCues(cues, 'k', options)).toEqual([]);
  });
});

describe('presets', () => {
  it('lets the last layer win without clearing the rest', () => {
    const config = mergePresets({ style: { logo: '/logo.svg', radius: 2 } }, resolvePreset('course'), { style: { radius: 20 } });
    expect(config.style).toMatchObject({ logo: '/logo.svg', radius: 20 });
    expect(config.skin).toBe('stacked');
    expect(config.behavior.savePosition).toBe(true);
  });
  it('reports an unknown preset', () => expect(() => resolvePreset('bestaatniet')).toThrow('bestaatniet'));
});

describe('style', () => {
  it('sees when a color disappears into its background', () => {
    expect([standsOut('#ffffff', '#fff'), standsOut('#ffffff', '#000000'), standsOut('#f5f5f5', '#ffffff'), standsOut('#ffcf24', '#0b2a6b')]).toEqual([false, true, false, true]);
  });

  it('chooses readable text on any brand color', () => {
    expect([readableOn('#ffd21f'), readableOn('#fff'), readableOn('#8c1c34'), readableOn('not a color')]).toEqual(['#000000', '#000000', '#ffffff', '#ffffff']);
  });
  it('converts only set colors and matches a light bar with dark buttons', () => {
    const plain = styleVariables(mergePresets({}).style);
    expect(plain).not.toHaveProperty('--pp-brand');
    expect(plain).not.toHaveProperty('--pp-frame');
    const light = styleVariables(mergePresets({ style: { controlsBackground: '#ffffff', borderWidth: 2, shadow: 'soft' } }).style);
    expect(light['--pp-icons']).toBe('#000000');
    expect(light['--pp-frame']).toMatch(/^0 0 0 2px #ffffff, /);
  });
});

describe('WatchTracker', () => {
  it('counts watched parts, not skipped parts', () => {
    const tracker = new WatchTracker();
    for (let time = 0; time <= 10; time += 0.5) tracker.tick(time, 100, 1);
    tracker.break();
    for (let time = 90; time <= 95; time += 0.5) tracker.tick(time, 100, 1);
    expect(tracker.secondsWatched).toBeCloseTo(15);
    expect(tracker.watchedPercent).toBe(17);
    expect(tracker.percentReached).toBe(95);
    expect(tracker.serialize().slice(20, 80)).toBe('0'.repeat(60));
  });
  it('treats a jump between two updates as seeking', () => {
    const tracker = new WatchTracker();
    tracker.tick(1, 100, 1);
    tracker.tick(50, 100, 1);
    expect(tracker.secondsWatched).toBe(0);
  });
});

describe('videoSchema', () => {
  it('describes video and chapters', () => {
    const schema = videoSchema({
      src: 'https://youtu.be/aqz-KE-bpKQ', title: 'Lesson 1', uploadDate: '2026-12-26', durationSeconds: 90, pageUrl: 'https://example.com/lesson',
      chapters: [{ time: 0, title: 'Start' }, { time: '1:00', title: 'Ending' }],
    });
    expect(schema).toMatchObject({
      name: 'Lesson 1', duration: 'PT90S', embedUrl: 'https://www.youtube.com/embed/aqz-KE-bpKQ',
      hasPart: [{ startOffset: 0, endOffset: 60 }, { startOffset: 60, endOffset: 90, url: 'https://example.com/lesson#t=60' }],
    });
  });
});

describe('calendarFile', () => {
  it('writes a readable appointment', () => {
    const file = calendarFile({ start: Date.UTC(2027, 2, 1, 18, 30), title: 'Sales, simply', url: 'https://example.com/webinar' });
    expect(file).toContain('DTSTART:20270301T183000Z\r\nDTEND:20270301T193000Z');
    expect(file).toContain('SUMMARY:Sales\\, simply');
  });
});

describe('broadcast status', () => {
  it('reads its own shape and the lifecycle answer of a Cloudflare live input', () => {
    expect(readStatus({ state: 'live', src: 'https://a.example/live.m3u8', startsAt: '2027-02-23T18:30:00Z' }, 'https://a.example/status'))
      .toEqual({ state: 'live', src: 'https://a.example/live.m3u8', startsAt: Date.parse('2027-02-23T18:30:00Z') });
    const lifecycle = 'https://customer-x.cloudflarestream.com/input1/lifecycle';
    expect(readStatus({ isInput: true, videoUID: 'abc123', live: true }, lifecycle)).toEqual({ state: 'live', src: 'https://customer-x.cloudflarestream.com/abc123/manifest/video.m3u8' });
    expect(readStatus({ isInput: true, videoUID: null, live: false }, lifecycle)).toEqual({ state: 'waiting' });
    expect(readStatus({ isInput: true, videoUID: '../evil', live: true }, lifecycle)).toEqual({ state: 'waiting' });
    expect(() => readStatus({ state: 'soon' }, lifecycle)).toThrow();
    expect(() => readStatus(null, lifecycle)).toThrow();
  });
  it('tells waiting, paused and over apart when the status only says "not on air"', () => {
    const end = { endsAt: '2027-02-23T19:15:00Z' };
    const before = Date.parse('2027-02-23T18:00:00Z');
    const after = Date.parse('2027-02-23T19:20:00Z');
    expect(broadcastPhase({ state: 'waiting' }, end, false, before)).toBe('waiting');
    expect(broadcastPhase({ state: 'waiting' }, end, true, before)).toBe('paused');
    expect(broadcastPhase({ state: 'waiting' }, end, true, after)).toBe('over');
    expect(broadcastPhase({ state: 'live' }, end, true, after)).toBe('live');
    expect(broadcastPhase(null, {}, false, after)).toBe('waiting');
  });
});
