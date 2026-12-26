import { describe, expect, it } from 'vitest';
import { parseCaptions, searchCues } from '../../src/core/captions';
import { mergePresets, resolvePreset } from '../../src/core/presets';
import { parseSource } from '../../src/core/source';
import { readableOn, styleVariables } from '../../src/core/style';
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
    ['https://www.loom.com/share/Mijn-uitleg-09b1aa507cb846138847bf8e98b56a71', { type: 'loom', id: '09b1aa507cb846138847bf8e98b56a71' }],
    ['https://vimeo.com/76979871/abc123', { type: 'vimeo', id: '76979871', hash: 'abc123' }],
    ['https://cdn.nl/film.m3u8?token=1', { type: 'hls', id: 'https://cdn.nl/film.m3u8?token=1' }],
    ['/audio/podcast.mp3', { type: 'audio', id: '/audio/podcast.mp3' }],
    ['/video/film.mp4', { type: 'file', id: '/video/film.mp4' }],
  ])('herkent %s', (input, expected) => expect(parseSource(input)).toEqual(expected));

  it.each(['javascript:alert(1)', 'https://www.youtube.com/@kanaal', 'https://www.loom.com/looms'])('weigert %s', (input) => {
    expect(() => parseSource(input)).toThrow();
  });
  it('laat zich niet misleiden door een nagemaakt domein', () => {
    expect(parseSource('https://nietyoutube.com/watch?v=aqz-KE-bpKQ').type).toBe('file');
  });
});

describe('tijd', () => {
  it.each([['1:20', 80], ['1:02:03', 3723], ['00:01.500', 1.5], ['00:01,500', 1.5], [12, 12], ['abc', null], [-1, null]])('%s wordt %s', (input, seconds) => {
    expect(parseTime(input)).toBe(seconds);
  });
  it('toont uren alleen als het nodig is', () => {
    expect(formatTime(75)).toBe('1:15');
    expect(formatTime(3723)).toBe('1:02:03');
  });
});

describe('ondertitels', () => {
  const cues = parseCaptions(`\uFEFFWEBVTT\r\n\r\n1\r\n00:01.000 --> 00:03.000 align:start\r\n<v Jan>Welkom bij de cursus &amp; veel plezier</v>\r\n\r\n00:04.000 --> 00:06.000\r\nWe beginnen met koffie`);
  it('leest VTT zonder opmaak', () => {
    expect(cues).toEqual([
      { start: 1, end: 3, text: 'Welkom bij de cursus & veel plezier' },
      { start: 4, end: 6, text: 'We beginnen met koffie' },
    ]);
  });
  it('leest SRT', () => {
    expect(parseCaptions('1\n00:00:01,000 --> 00:00:02,500\nHallo')).toEqual([{ start: 1, end: 2.5, text: 'Hallo' }]);
  });
  it('vindt een woord met een tikfout, maar niet zomaar iets', () => {
    const options = { minLength: 2, threshold: 0.3 };
    expect(searchCues(cues, 'kofie', options).map((cue) => cue.start)).toEqual([4]);
    expect(searchCues(cues, 'factuur', options)).toEqual([]);
    expect(searchCues(cues, 'k', options)).toEqual([]);
  });
});

describe('presets', () => {
  it('laat de laatste laag winnen zonder de rest te wissen', () => {
    const config = mergePresets({ style: { logo: '/logo.svg', radius: 2 } }, resolvePreset('course'), { style: { radius: 20 } });
    expect(config.style).toMatchObject({ logo: '/logo.svg', radius: 20 });
    expect(config.skin).toBe('stacked');
    expect(config.behavior.savePosition).toBe(true);
  });
  it('meldt een onbekende preset', () => expect(() => resolvePreset('bestaatniet')).toThrow('bestaatniet'));
});

describe('stijl', () => {
  it('kiest leesbare tekst op elke merkkleur', () => {
    expect([readableOn('#ffd21f'), readableOn('#fff'), readableOn('#8c1c34'), readableOn('geen kleur')]).toEqual(['#000000', '#000000', '#ffffff', '#ffffff']);
  });
  it('zet alleen ingestelde kleuren om en volgt een lichte balk met donkere knoppen', () => {
    const plain = styleVariables(mergePresets({}).style);
    expect(plain).not.toHaveProperty('--pp-brand');
    expect(plain).not.toHaveProperty('--pp-frame');
    const light = styleVariables(mergePresets({ style: { controlsBackground: '#ffffff', borderWidth: 2, shadow: 'soft' } }).style);
    expect(light['--pp-icons']).toBe('#000000');
    expect(light['--pp-frame']).toMatch(/^0 0 0 2px #ffffff, /);
  });
});

describe('WatchTracker', () => {
  it('telt gekeken stukken, geen overgeslagen stukken', () => {
    const tracker = new WatchTracker();
    for (let time = 0; time <= 10; time += 0.5) tracker.tick(time, 100, 1);
    tracker.break();
    for (let time = 90; time <= 95; time += 0.5) tracker.tick(time, 100, 1);
    expect(tracker.secondsWatched).toBeCloseTo(15);
    expect(tracker.watchedPercent).toBe(17);
    expect(tracker.percentReached).toBe(95);
    expect(tracker.serialize().slice(20, 80)).toBe('0'.repeat(60));
  });
  it('ziet een sprong tussen twee meldingen als spoelen', () => {
    const tracker = new WatchTracker();
    tracker.tick(1, 100, 1);
    tracker.tick(50, 100, 1);
    expect(tracker.secondsWatched).toBe(0);
  });
});

describe('videoSchema', () => {
  it('beschrijft video en hoofdstukken', () => {
    const schema = videoSchema({
      src: 'https://youtu.be/aqz-KE-bpKQ', title: 'Les 1', uploadDate: '2026-12-26', durationSeconds: 90, pageUrl: 'https://voorbeeld.nl/les',
      chapters: [{ time: 0, title: 'Begin' }, { time: '1:00', title: 'Slot' }],
    });
    expect(schema).toMatchObject({
      name: 'Les 1', duration: 'PT90S', embedUrl: 'https://www.youtube.com/embed/aqz-KE-bpKQ',
      hasPart: [{ startOffset: 0, endOffset: 60 }, { startOffset: 60, endOffset: 90, url: 'https://voorbeeld.nl/les#t=60' }],
    });
  });
});
