import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forwardToPage, measureFrames } from '../../src/core/frames';
import { googleAnalytics, googleTagManager, metaPixel } from '../../src/core/measure';
import type { PlayerEvent } from '../../src/core/types';
import { cleanAddress } from '../../src/standalone/page-tags';

const event = (type: PlayerEvent['type'], changes: Partial<PlayerEvent> = {}): PlayerEvent => ({
  type, videoId: 'intro', title: 'How it works', sessionId: 's1', time: 12.4, duration: 60.2, percent: 20.6, watchedPercent: 20, ...changes,
});
const steps = ['10', '25', '50', '75', '90'].map((detail) => event('watched', { detail }));
const page = window as unknown as Record<string, unknown>;
const gtag = vi.fn();
const fbq = vi.fn();
const names = () => gtag.mock.calls.map(([, name]) => name as string);

beforeEach(() => {
  gtag.mockReset();
  fbq.mockReset();
  page.gtag = gtag;
  page.fbq = fbq;
  page.dataLayer = [];
  window.history.replaceState(null, '', '/course?email=viewer@example.com#part');
});
afterEach(() => { document.documentElement.lang = ''; });

describe('googleAnalytics', () => {
  it('sends start, five steps and the end once per viewing', () => {
    const { onEvent } = googleAnalytics();
    for (const item of [event('play'), event('pause'), event('play'), ...steps, ...steps, event('ended', { watchedPercent: 98 }), event('ended', { watchedPercent: 98 })]) onEvent!(item);
    expect(names()).toEqual(['video_start', ...Array<string>(5).fill('video_progress'), 'video_complete']);
    expect(gtag.mock.calls.map(([, , parameters]) => (parameters as { video_milestone: string }).video_milestone)).toEqual(['Start', '10%', '25%', '50%', '75%', '90%', 'End']);
    onEvent!(event('play', { sessionId: 's2' }));
    expect(names()).toHaveLength(8);
  });

  it('uses the names of Google and leaves personal data out of the address', () => {
    googleAnalytics({ sendTo: 'G-TEST1234', parameters: { content_group: 'Academy' } }).onEvent!(event('play'));
    expect(gtag).toHaveBeenCalledWith('event', 'video_start', {
      content_group: 'Academy', video_provider: 'Prestige Player', video_title: 'How it works', video_url: `${window.location.origin}/course`,
      video_duration: 60, video_current_time: 12, video_percent: 0, video_milestone: 'Start', visible: true, send_to: 'G-TEST1234',
    });
  });

  it('does not count skipping to the end as finished', () => {
    googleAnalytics().onEvent!(event('ended', { watchedPercent: 12 }));
    expect(gtag).not.toHaveBeenCalled();
  });

  it('only counts an error that stops the video', () => {
    const { onEvent } = googleAnalytics();
    onEvent!(event('error', { detail: 'Captions not found', fatal: false }));
    expect(gtag).not.toHaveBeenCalled();
    onEvent!(event('error', { detail: 'https://secret.example.com/video.mp4', fatal: true }));
    expect(names()).toEqual(['video_error']);
    expect(JSON.stringify(gtag.mock.calls)).not.toContain('secret');
  });

  it('starts at the start when permission comes halfway', () => {
    let allowed = false;
    const { onEvent } = googleAnalytics({ allowed: () => allowed });
    onEvent!(event('play'));
    onEvent!(steps[0]!);
    expect(gtag).not.toHaveBeenCalled();
    allowed = true;
    onEvent!(steps[1]!);
    expect(names()).toEqual(['video_start', 'video_progress']);
  });

  it('waits for a tag that loads later, and survives one that breaks', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { onEvent } = googleAnalytics();
    delete page.gtag;
    onEvent!(event('play'));
    page.gtag = () => { throw new Error('broken'); };
    expect(() => onEvent!(event('play'))).not.toThrow();
    page.gtag = gtag;
    onEvent!(event('play'));
    expect(names()).toEqual(['video_start']);
  });

  it('writes the values in the language of the page', () => {
    document.documentElement.lang = 'nl-NL';
    googleAnalytics().onEvent!(event('ended', { watchedPercent: 100 }));
    expect(gtag.mock.calls.at(-1)![2]).toMatchObject({ video_milestone: 'Einde' });
  });
});

describe('leads and clicks', () => {
  const actions = [event('register', { detail: 'viewer@example.com' }), event('email', { detail: 'viewer@example.com' }), event('giveaway-click', { detail: '/files/secret.pdf' }), event('offer-click', { detail: '/secret' })];

  it('reaches every tool without the email address or the link', () => {
    for (const { onEvent } of [googleAnalytics(), googleTagManager(), metaPixel()]) actions.forEach((item) => onEvent!(item));
    expect(names()).toEqual(['generate_lead', 'generate_lead', 'resource_download', 'video_cta_click']);
    expect(gtag.mock.calls.map(([, , parameters]) => (parameters as { action_type: string }).action_type)).toEqual(['webinar', 'email form', 'giveaway', 'offer']);
    expect(fbq.mock.calls).toEqual([
      ['track', 'Lead', { content_category: 'webinar', content_name: 'How it works' }],
      ['track', 'Lead', { content_category: 'email form', content_name: 'How it works' }],
      ['trackCustom', 'ResourceDownload', { content_category: 'giveaway', content_name: 'How it works' }],
      ['trackCustom', 'OfferClick', { content_category: 'offer', content_name: 'How it works' }],
    ]);
    const sent = JSON.stringify([gtag.mock.calls, fbq.mock.calls, page.dataLayer]);
    expect(sent).not.toContain('viewer@example.com');
    expect(sent).not.toContain('secret');
  });
});

describe('metaPixel', () => {
  it('tells Meta that a video started and ended, not which one or how far', () => {
    const { onEvent } = metaPixel({ pixelId: '1234567890' });
    for (const item of [event('play'), ...steps, event('ended', { watchedPercent: 95 })]) onEvent!(item);
    expect(fbq.mock.calls).toEqual([
      ['trackSingleCustom', '1234567890', 'VideoStart', { content_category: 'video' }],
      ['trackSingleCustom', '1234567890', 'VideoComplete', { content_category: 'video' }],
    ]);
  });
});

describe('googleTagManager', () => {
  it('clears values of an earlier event', () => {
    const { onEvent } = googleTagManager();
    onEvent!(event('play'));
    onEvent!(event('offer-click'));
    const [start, click] = page.dataLayer as [Record<string, unknown>, Record<string, unknown>];
    expect(start).toMatchObject({ event: 'video_start', video_milestone: 'Start' });
    expect(click).toMatchObject({ event: 'video_cta_click', action_type: 'offer' });
    expect('video_milestone' in click && click.video_milestone === undefined).toBe(true);
  });

  it('does nothing before Tag Manager is on the page', () => {
    delete page.dataLayer;
    googleTagManager().onEvent!(event('play'));
    expect(page.dataLayer).toBeUndefined();
  });
});

describe('a player in an iframe', () => {
  it('keeps details inside', () => {
    const post = vi.fn();
    vi.spyOn(window, 'parent', 'get').mockReturnValue({ postMessage: post } as unknown as Window);
    const { onEvent } = forwardToPage();
    onEvent!(event('register', { detail: 'viewer@example.com' }));
    onEvent!(steps[0]!);
    expect(JSON.stringify(post.mock.calls)).not.toContain('viewer@example.com');
    expect(post.mock.calls[1]![0]).toMatchObject({ event: { type: 'watched', detail: '10' } });
    vi.restoreAllMocks();
  });

  it('is only believed when the message comes from your own server', () => {
    const stop = measureFrames('https://video.example.com/', [googleAnalytics()]);
    const say = (origin: string, data: unknown) => window.dispatchEvent(new MessageEvent('message', { origin, data }));
    const data = { type: 'prestige-player:event', event: event('play') };
    say('https://stranger.example', data);
    say('https://video.example.com', 'something else');
    say('https://video.example.com', { ...data, event: { type: 'play' } });
    expect(gtag).not.toHaveBeenCalled();
    say('https://video.example.com', data);
    expect(names()).toEqual(['video_start']);
    stop();
    say('https://video.example.com', { ...data, event: event('play', { sessionId: 's2' }) });
    expect(names()).toHaveLength(1);
  });
});

describe('cleanAddress', () => {
  it('only keeps where a visitor came from', () => {
    expect(cleanAddress('https://video.example.com/v/a?email=x@example.com&utm_source=mail&gclid=1&pp-seat=abc#x')).toBe('https://video.example.com/v/a?utm_source=mail&gclid=1');
  });
});
