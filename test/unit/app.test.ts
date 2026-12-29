import { afterEach, describe, expect, it, vi } from 'vitest';
import { barsOf } from '../../admin/days';
import { appDetails, appPlatform, EVENT_MESSAGE, forwardToApp, packDetails, sendAppHeaders, waitForApp, type AppDetails } from '../../src/core/app-frame';
import { firebaseAnalytics, metaAppEvents } from '../../src/core/app-measure';
import type { PlayerEvent } from '../../src/core/types';

const page = window as unknown as Record<string, unknown>;
const event = (type: PlayerEvent['type'], changes: Partial<PlayerEvent> = {}): PlayerEvent => ({
  type, videoId: 'intro', title: 'How it works', sessionId: 's1', time: 12.4, duration: 60.2, percent: 20.6, watchedPercent: 20, ...changes,
});
const inApp = (details: AppDetails) => {
  const postMessage = vi.fn();
  page.ReactNativeWebView = { postMessage, injectedObjectJson: () => JSON.stringify(packDetails(details)) };
  return postMessage;
};
afterEach(() => {
  delete page.ReactNativeWebView;
  delete page.Capacitor;
});

describe('a player page inside an app', () => {
  it('knows the app and the viewer, whatever signs a name has', () => {
    const details: AppDetails = { platform: 'ios', viewer: { name: 'O\'Brien "Bo" `x` ${1} </script>' }, headers: { Authorization: 'Bearer abc' } };
    inApp(details);
    expect(appDetails()).toEqual(details);
    expect(appPlatform()).toBe('ios');
  });
  it('is an ordinary website without an app, or with one that says something odd', () => {
    expect(appDetails()).toBeNull();
    expect(appPlatform()).toBe('web');
    page.ReactNativeWebView = { postMessage: vi.fn(), injectedObjectJson: () => '{"prestige":"%7B%22platform%22%3A%22toaster%22%7D"}' };
    expect(appPlatform()).toBe('web');
  });
  it('recognizes Capacitor', () => {
    page.Capacitor = { getPlatform: () => 'android' };
    expect(appPlatform()).toBe('android');
  });
  it('waits for details that arrive just after the page, and not on a website', async () => {
    await expect(waitForApp()).resolves.toBeNull();
    page.ReactNativeWebView = { postMessage: vi.fn() };
    setTimeout(() => inApp({ platform: 'android' }), 60);
    await expect(waitForApp()).resolves.toEqual({ platform: 'android' });
  });
  it('passes on events without email addresses and links', () => {
    const postMessage = inApp({ platform: 'ios' });
    forwardToApp().onEvent!(event('email', { detail: 'viewer@example.com' }));
    forwardToApp().onEvent!(event('watched', { detail: '25' }));
    expect(postMessage.mock.calls.join()).not.toContain('viewer@example.com');
    expect(JSON.parse(postMessage.mock.calls[1]![0] as string)).toMatchObject({ type: EVENT_MESSAGE, event: { type: 'watched', detail: '25' } });
  });
  it('gives the headers of the app to its own server only', async () => {
    const real = window.fetch;
    const send = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response());
    window.fetch = send;
    sendAppHeaders({ Authorization: 'Bearer abc' });
    await window.fetch(`${window.location.origin}/api/play/lesson`);
    await window.fetch('https://elsewhere.example.com/video.m3u8');
    window.fetch = real;
    expect((send.mock.calls[0]![0] as Request).headers.get('Authorization')).toBe('Bearer abc');
    expect(send.mock.calls[1]).toEqual(['https://elsewhere.example.com/video.m3u8', undefined]);
  });
});

describe('measuring in an app', () => {
  it('sends Firebase the same names as a website, without personal data', () => {
    const log = vi.fn();
    const { onEvent } = firebaseAnalytics(log, { parameters: { content_group: 'Academy' } });
    for (const item of [event('play'), event('play'), event('watched', { detail: '10' }), event('email', { detail: 'viewer@example.com' }), event('error', { detail: 'https://secret.example.com', fatal: true })]) onEvent!(item);
    expect(log.mock.calls.map(([name]) => name as string).slice(0, 2)).toEqual(['video_start', 'video_progress']);
    expect(log.mock.calls[0]![1]).toEqual({
      content_group: 'Academy', video_provider: 'Prestige Player', video_title: 'How it works', video_duration: 60, video_current_time: 12, video_percent: 0, video_milestone: 'Start',
    });
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/viewer@example.com|secret/);
  });
  it('sends nothing without permission, and survives a package that fails', async () => {
    const log = vi.fn(() => Promise.reject(new Error('No connection')));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    firebaseAnalytics(log, { allowed: () => false }).onEvent!(event('play'));
    expect(log).not.toHaveBeenCalled();
    metaAppEvents(log).onEvent!(event('play'));
    await new Promise((resolve) => setTimeout(resolve));
    expect(log).toHaveBeenCalledWith('VideoStart', { content_category: 'video' });
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe('barsOf', () => {
  const rows = [{ day: '2026-12-01', web: 2, ios: 1, android: 0 }, { day: '2026-12-03', web: 0, ios: 0, android: 4 }];
  it('shows a bar for each day, also without views', () => {
    expect(barsOf(rows, null, '2026-11-30', '2026-12-04').map(({ views }) => views)).toEqual([0, 3, 0, 4, 0]);
    expect(barsOf(rows, 'ios', null, '2026-12-03').map(({ views }) => views)).toEqual([1, 0, 0]);
  });
  it('counts weeks in a long period and loses nothing', () => {
    const bars = barsOf(rows, null, '2026-08-01', '2026-12-04');
    expect(bars[0]).toMatchObject({ day: '2026-08-01', until: '2026-08-07' });
    expect(bars.at(-1)!.until).toBe('2026-12-04');
    expect(bars.reduce((sum, { views }) => sum + views, 0)).toBe(7);
  });
});
