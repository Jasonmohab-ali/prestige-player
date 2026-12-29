import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MediaState, ViewReport } from '../../src/core/types';

const storage = vi.hoisted(() => new Map<string, string>());
const phone = vi.hoisted(() => {
  type Listener = (event: Record<string, unknown>) => void;
  const listeners = new Map<string, Listener>();
  const player = {
    status: 'loading', playing: false, duration: 0, currentTime: 0, availableSubtitleTracks: [] as Array<{ label: string; language: string }>,
    availableVideoTracks: [] as Array<{ size: { width: number; height: number } }>, subtitleTrack: null as unknown, maxResolution: null as unknown,
    play: vi.fn(), pause: vi.fn(), release: vi.fn(),
    addListener: (name: string, listener: Listener) => {
      listeners.set(name, listener);
      return { remove: () => listeners.delete(name) };
    },
  };
  return { player, listeners, say: (name: string, event: Record<string, unknown> = {}) => listeners.get(name)!(event), active: undefined as ((state: string) => void) | undefined };
});
vi.mock('react-native', () => ({
  Platform: { OS: 'ios' },
  AppState: { addEventListener: (_name: string, listener: (state: string) => void) => { phone.active = listener; return { remove: () => undefined }; } },
}));
vi.mock('expo-video', () => ({ createVideoPlayer: vi.fn(() => phone.player), isPictureInPictureSupported: () => true }));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: async (key: string) => storage.get(key) ?? null, setItem: async (key: string, value: string) => { storage.set(key, value); } },
}));

const { openVideo } = await import('../../src/native/provider');
const { emptyOutbox, reportFromApp } = await import('../../src/native/report');
const { loadOutbox, saveOutbox } = await import('../../src/core/storage');

const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

describe('openVideo', () => {
  const open = async (startAt = 0) => {
    let state: Partial<MediaState> = {};
    const provider = await openVideo({ show: vi.fn(), settings: () => ({ background: false }) }, { type: 'hls', id: 'https://example.com/video.m3u8' }, {
      title: 'Lesson', muted: false, volume: 1, startAt, onChange: (changes) => { state = { ...state, ...changes }; },
    } as Parameters<typeof openVideo>[2]);
    return { provider, state: () => state };
  };
  const load = () => {
    Object.assign(phone.player, { status: 'readyToPlay', duration: 60 });
    phone.say('statusChange', { status: 'readyToPlay' });
  };
  beforeEach(() => {
    vi.clearAllMocks();
    Object.assign(phone.player, { status: 'loading', playing: false, duration: 0, currentTime: 0, availableVideoTracks: [], availableSubtitleTracks: [] });
  });

  it('plays once the video is there, from where someone left off', async () => {
    const { provider, state } = await open(20);
    provider.play();
    phone.player.play.mockClear();
    load();
    expect(phone.player.currentTime).toBe(20);
    expect(phone.player.play).toHaveBeenCalled();
    expect(state()).toMatchObject({ ready: true, duration: 60 });
  });
  it('does not take waiting for the internet for a pause', async () => {
    const { provider, state } = await open();
    provider.play();
    load();
    phone.say('playingChange', { isPlaying: true });
    phone.player.status = 'loading';
    phone.say('playingChange', { isPlaying: false });
    expect(state()).toMatchObject({ playing: true, buffering: true });
    phone.say('playingChange', { isPlaying: true });
    phone.player.status = 'readyToPlay';
    phone.say('playingChange', { isPlaying: false });
    expect(state()).toMatchObject({ playing: false, buffering: false });
  });
  it('ignores the old position just after a jump', async () => {
    const { provider, state } = await open();
    load();
    provider.seek(40);
    phone.say('timeUpdate', { currentTime: 3, bufferedPosition: 10 });
    expect(state().currentTime).toBe(40);
    phone.say('timeUpdate', { currentTime: 40.2, bufferedPosition: 50 });
    expect(state()).toMatchObject({ currentTime: 40.2, buffered: 50 });
  });
  it('offers each height once and leaves captions off until someone picks them', async () => {
    const { provider, state } = await open();
    phone.player.availableVideoTracks = [360, 1080, 1080].map((height) => ({ size: { width: height * 2, height } }));
    phone.player.availableSubtitleTracks = [{ label: 'English', language: 'en' }];
    phone.player.subtitleTrack = phone.player.availableSubtitleTracks[0];
    load();
    expect(state().qualities).toEqual([{ id: 0, label: '1080p' }, { id: 1, label: '360p' }]);
    expect(phone.player.subtitleTrack).toBeNull();
    provider.setQuality!(1);
    expect(phone.player.maxResolution).toEqual({ width: 720, height: 360 });
    provider.setNativeCaption!('native-0');
    expect(phone.player.subtitleTrack).toMatchObject({ language: 'en' });
  });
  it('tells a missing video from a lost connection', async () => {
    const fetching = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(null, { status: 404 }));
    const { state } = await open();
    phone.say('statusChange', { status: 'error' });
    await settle();
    expect(state()).toMatchObject({ lostConnection: false, error: expect.stringContaining('not found') as string });
    fetching.mockRejectedValueOnce(new TypeError('Network request failed'));
    phone.say('statusChange', { status: 'error' });
    await settle();
    expect(state().lostConnection).toBe(true);
    fetching.mockRestore();
  });
  it('refuses a video that needs a web page', async () => {
    await expect(openVideo({ show: vi.fn(), settings: () => ({ background: false }) }, { type: 'youtube', id: 'x' }, {} as Parameters<typeof openVideo>[2])).rejects.toThrow('RemotePlayer');
  });
});

describe('reports from an app', () => {
  const url = 'https://video.example.com/api/views';
  const report = (sessionId: string, secondsWatched: number) => ({ sessionId, videoId: 'lesson', secondsWatched, platform: 'ios' }) as ViewReport;
  beforeEach(() => saveOutbox([]));

  it('keeps what does not arrive and sends it when the app comes back', async () => {
    const fetching = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Network request failed'));
    const { onReport } = reportFromApp(url, () => ({ Authorization: 'Bearer abc' }));
    onReport!(report('one', 5), false);
    await settle();
    onReport!(report('one', 9), false);
    onReport!(report('two', 3), false);
    await settle();
    expect(loadOutbox().map((item) => [item.report.sessionId, item.report.secondsWatched])).toEqual([['one', 9], ['two', 3]]);
    expect([...storage.values()].join()).not.toContain('Bearer');

    fetching.mockReset().mockResolvedValue(new Response());
    const stop = emptyOutbox(url, () => ({ Authorization: 'Bearer abc' }));
    phone.active!('active');
    await settle();
    expect(fetching).toHaveBeenCalledTimes(2);
    expect(fetching.mock.calls[0]![1]!.headers).toMatchObject({ Authorization: 'Bearer abc' });
    expect(loadOutbox()).toEqual([]);
    stop();
    fetching.mockRestore();
  });
  it('gives up on a refused report but not on a busy server', async () => {
    const fetching = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(null, { status: 400 })).mockResolvedValueOnce(new Response(null, { status: 429 }));
    const { onReport } = reportFromApp(url);
    onReport!(report('bad', 5), false);
    onReport!(report('busy', 5), false);
    await settle();
    expect(loadOutbox().map((item) => item.report.sessionId)).toEqual(['busy']);
    fetching.mockRestore();
  });
});
