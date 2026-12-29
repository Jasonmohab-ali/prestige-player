import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { packDetails } from '../../src/core/app-frame';
import { PlayerController, type ControllerOptions } from '../../src/core/controller';
import { providers } from '../../src/core/providers';
import type { Provider, ProviderOptions } from '../../src/core/providers/types';
import type { PlayerEvent, ViewReport } from '../../src/core/types';

let send: ProviderOptions['onChange'];
let provider: Provider;

beforeEach(() => {
  localStorage.clear();
  provider = {
    video: document.createElement('video'), play: vi.fn(), pause: vi.fn(), seek: vi.fn(), setVolume: vi.fn(), setMuted: vi.fn(),
    setRate: vi.fn(), setQuality: vi.fn(), setNativeCaption: vi.fn(), destroy: vi.fn(),
  };
  vi.spyOn(providers, 'file').mockImplementation(async (_mount, options) => {
    send = options.onChange;
    return provider;
  });
});

const started: PlayerController[] = [];
afterEach(() => { started.splice(0).forEach((controller) => controller.detach()); });
async function start(options: Partial<ControllerOptions> = {}) {
  const events: PlayerEvent[] = [];
  const reports: ViewReport[] = [];
  const controller = new PlayerController({
    source: { type: 'file', id: '/film.mp4' }, onEvent: (event) => events.push(event),
    analytics: [{ onReport: (report) => reports.push(report) }], ...options,
  });
  started.push(controller);
  controller.attach(document.createElement('div'));
  await controller.load();
  send({ ready: true, duration: 100 });
  return { controller, events, reports, types: () => events.map((event) => event.type) };
}
const watch = (from: number, to: number) => {
  for (let time = from; time <= to; time += 0.5) send({ currentTime: time });
};

describe('PlayerController', () => {
  it('stops for the email form and then continues', async () => {
    const { controller } = await start({ interrupts: [{ id: 'email', at: 20, repeats: false }] });
    void controller.play();
    send({ playing: true });
    watch(0, 19.5);
    expect(controller.getState().interrupt).toBeNull();
    watch(20, 20);
    expect(controller.getState().interrupt).toBe('email');
    expect(provider.pause).toHaveBeenCalled();
    void controller.play();
    expect(provider.play).toHaveBeenCalledTimes(1);
    controller.resolveInterrupt('email');
    expect(provider.play).toHaveBeenCalledTimes(2);
  });

  it('does not let viewers bypass the form by seeking ahead', async () => {
    const { controller } = await start({ interrupts: [{ id: 'email', at: 20, repeats: false }] });
    void controller.play();
    send({ playing: true });
    controller.seek(80);
    expect(controller.getState().interrupt).toBe('email');
  });

  it('shows the offer only at the real end, and again after rewatching', async () => {
    const { controller, types } = await start({ interrupts: [{ id: 'cta', at: 100, repeats: true }] });
    void controller.play();
    send({ playing: true });
    watch(0, 100);
    expect(controller.getState().interrupt).toBeNull();
    send({ playing: false, ended: true });
    expect(controller.getState().interrupt).toBe('cta');
    expect(types()).not.toContain('complete');
    controller.replay();
    send({ playing: true, ended: false });
    send({ playing: false, ended: true });
    expect(controller.getState().interrupt).toBe('cta');
  });

  it('reports every ten percent once', async () => {
    const { controller, events } = await start();
    void controller.play();
    send({ playing: true });
    watch(0, 35);
    controller.seek(5);
    watch(5, 35);
    expect(events.filter((event) => event.type === 'milestone').map((event) => event.detail)).toEqual(['10', '20', '30']);
  });

  it('reports what was really watched, not where someone skipped to', async () => {
    const { controller, events } = await start({ title: 'Lesson' });
    void controller.play();
    send({ playing: true });
    watch(0, 12);
    controller.seek(80);
    watch(80, 96);
    const watched = events.filter((event) => event.type === 'watched');
    expect(watched.map((event) => event.detail)).toEqual(['10', '25']);
    expect(watched[0]).toMatchObject({ title: 'Lesson' });
  });

  it('remembers the position and resumes there', async () => {
    const first = await start({ savePosition: true });
    void first.controller.play();
    send({ playing: true });
    watch(0, 42);
    first.controller.detach();
    await start({ savePosition: true });
    expect(vi.mocked(providers.file).mock.lastCall?.[1].startAt).toBe(42);
  });

  it('sends a view report when leaving', async () => {
    const { controller, reports } = await start({ title: 'Lesson' });
    void controller.play();
    send({ playing: true });
    watch(0, 10);
    controller.detach();
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({ title: 'Lesson', duration: 100, secondsWatched: 10, percentReached: 10 });
    expect(provider.destroy).toHaveBeenCalled();
  });

  it('reports a loading error and can try again', async () => {
    vi.mocked(providers.file).mockRejectedValueOnce(new Error('Video not found'));
    const controller = new PlayerController({ source: { type: 'file', id: '/weg.mp4' } });
    controller.attach(document.createElement('div'));
    await controller.load();
    expect(controller.getState().error).toBe('Video not found');
    controller.retry();
    await controller.load();
    expect(controller.getState().error).toBeNull();
    expect(provider.play).toHaveBeenCalled();
  });

  describe('noSkipAhead', () => {
    let clock = 0;
    beforeEach(() => {
      clock = 1000;
      vi.spyOn(performance, 'now').mockImplementation(() => clock);
    });
    /** Plays at normal speed, so the clock moves along. */
    const watchLive = (from: number, to: number) => {
      for (let time = from; time <= to; time += 0.5) { clock += 500; send({ currentTime: time }); }
    };
    const begin = async (options: Partial<ControllerOptions> = {}) => {
      const result = await start({ noSkipAhead: true, ...options });
      void result.controller.play();
      send({ playing: true });
      return result;
    };

    it('only lets viewers go back, also with chapters', async () => {
      const { controller } = await begin();
      watchLive(0, 30);
      controller.seek(80);
      expect(controller.getState().currentTime).toBe(30);
      controller.jump(90, 'Chapter');
      expect(controller.getState().currentTime).toBe(30);
      controller.seek(10);
      expect(provider.seek).toHaveBeenLastCalledWith(10);
      controller.seek(25);
      expect(provider.seek).toHaveBeenLastCalledWith(25);
    });

    it('puts viewers back who skip outside the player, also to the end', async () => {
      const { controller, types } = await begin();
      watchLive(0, 20);
      send({ currentTime: 70 });
      expect(provider.seek).toHaveBeenLastCalledWith(20);
      expect(controller.getState().currentTime).toBe(20);
      send({ playing: false, ended: true });
      expect(controller.getState().ended).toBe(false);
      expect(types()).not.toContain('ended');
    });

    it('accepts a late report from a background tab and a regular end', async () => {
      const { controller, types } = await begin();
      watchLive(0, 20);
      clock += 60_000;
      send({ currentTime: 80 });
      expect(controller.getState().reached).toBe(80);
      clock += 20_000;
      send({ playing: false, ended: true });
      expect(types()).toContain('ended');
      controller.seek(100);
      expect(controller.getState().currentTime).toBe(100);
    });

    it('gives no credit for a long pause', async () => {
      const { controller } = await begin();
      watchLive(0, 20);
      send({ playing: false });
      clock += 600_000;
      send({ playing: true });
      send({ currentTime: 90 });
      expect(controller.getState().currentTime).toBe(20);
    });

    it('limits the speed and remembers how far someone got', async () => {
      const { controller } = await begin();
      controller.setRate(2);
      expect(provider.setRate).toHaveBeenLastCalledWith(1);
      watchLive(0, 40);
      controller.detach();
      const { controller: later } = await start({ noSkipAhead: true });
      expect(later.getState().reached).toBe(40);
    });
  });

  it('still loads when the pointer is over the player before it is attached', async () => {
    const controller = new PlayerController({ source: { type: 'file', id: '/film.mp4' } });
    await controller.load();
    controller.attach(document.createElement('div'));
    void controller.play();
    await vi.waitFor(() => expect(provider.play).toHaveBeenCalled());
  });
});

describe('live session', () => {
  const ago = (seconds: number) => Date.now() - seconds * 1000;
  const position = () => vi.mocked(providers.file).mock.lastCall![1].startAt;

  it('starts where the clock is and ignores pausing, seeking and speed', async () => {
    const { controller } = await start({ liveStart: ago(40), savePosition: true });
    expect(position()).toBeCloseTo(40, 0);
    void controller.play();
    send({ playing: true, currentTime: 40 });
    vi.mocked(provider.seek).mockClear();
    controller.toggle();
    controller.seek(90);
    controller.skip(-20);
    controller.jump(5);
    controller.replay();
    controller.setRate(2);
    expect(provider.pause).not.toHaveBeenCalled();
    expect(provider.seek).not.toHaveBeenCalled();
    expect(provider.setRate).toHaveBeenLastCalledWith(1);
  });

  it('joins at the current moment again after a stop', async () => {
    const { controller } = await start({ liveStart: ago(40) });
    void controller.play();
    send({ playing: true, currentTime: 40 });
    send({ playing: false, currentTime: 12 });
    void controller.play();
    expect(vi.mocked(provider.seek).mock.lastCall![0]).toBeCloseTo(40, 0);
  });

  it('counts what someone missed as passed, so the offer is there', async () => {
    const { controller } = await start({ liveStart: ago(40), noSkipAhead: true });
    void controller.play();
    send({ playing: true, currentTime: 40.5 });
    expect(controller.getState().reached).toBeCloseTo(40.5, 0);
  });

  it('is over for whoever comes after the end, without counting it as watched', async () => {
    const { controller, types } = await start({ liveStart: ago(500) });
    expect(controller.getState().interrupt).toBe('over');
    send({ ended: true, currentTime: 100 });
    void controller.play();
    expect(provider.play).not.toHaveBeenCalled();
    expect(types()).not.toContain('ended');
    controller.release();
    expect(provider.seek).toHaveBeenLastCalledWith(0);
    expect(provider.play).toHaveBeenCalled();
    controller.seek(50);
    expect(controller.getState()).toMatchObject({ live: false, currentTime: 50, interrupt: null });
  });

  it('lets a video that runs slightly behind play to its end and then closes', async () => {
    const { controller, types } = await start({ liveStart: ago(98) });
    void controller.play();
    controller.update({ liveStart: ago(101) });
    send({ playing: true, currentTime: 98 });
    expect(controller.getState().interrupt).toBeNull();
    send({ playing: false, currentTime: 100, ended: true });
    expect(types()).toEqual(expect.arrayContaining(['ended', 'complete']));
    expect(controller.getState().interrupt).toBe('over');
  });
});

describe('double speed while holding', () => {
  it('goes back to the chosen speed and does not remember the double one', async () => {
    const { controller } = await start();
    controller.setRate(1.25);
    void controller.play();
    send({ playing: true });
    expect(controller.playFast(true)).toBe(true);
    send({ rate: 2 });
    expect(provider.setRate).toHaveBeenLastCalledWith(2);
    expect(controller.playFast(false)).toBe(true);
    expect(provider.setRate).toHaveBeenLastCalledWith(1.25);
    expect(controller.getState()).toMatchObject({ rate: 1.25, fast: false });
    expect(localStorage.getItem('prestige:preferences') ?? '').not.toContain('"rate":2');
  });
  it('stops when the video pauses', async () => {
    const { controller } = await start();
    void controller.play();
    send({ playing: true });
    controller.playFast(true);
    send({ playing: false });
    expect(controller.getState()).toMatchObject({ rate: 1, fast: false });
  });
  it.each<[string, Partial<ControllerOptions>]>([['no skipping ahead', { noSkipAhead: true }], ['a live session', { liveStart: Date.now() - 5000 }]])('is not possible with %s', async (_, options) => {
    const { controller } = await start(options);
    void controller.play();
    send({ playing: true });
    expect(controller.playFast(true)).toBe(false);
    expect(controller.getState().fast).toBe(false);
  });
  it('is not possible for a source with one speed', async () => {
    const { controller } = await start();
    send({ playing: true, capabilities: { rate: false, pip: false, quality: false } });
    expect(controller.playFast(true)).toBe(false);
  });
});

describe('lost connection', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });
  const lost = { error: 'The connection was lost while loading.', lostConnection: true, playing: false };

  it('tries again by itself, at the same position, and reports one error', async () => {
    const { controller, types } = await start();
    void controller.play();
    send({ playing: true, currentTime: 42 });
    send(lost);
    expect(controller.getState()).toMatchObject({ reconnecting: true, error: lost.error });
    await vi.advanceTimersByTimeAsync(1500);
    expect(providers.file).toHaveBeenCalledTimes(2);
    expect(vi.mocked(providers.file).mock.calls[1]![1].startAt).toBe(42);
    expect(controller.getState().error).toBeNull();
    send(lost);
    await vi.advanceTimersByTimeAsync(4000);
    expect(providers.file).toHaveBeenCalledTimes(3);
    expect(types().filter((type) => type === 'error')).toHaveLength(1);
  });
  it('gives up after a while and leaves the choice to the viewer', async () => {
    const { controller } = await start();
    void controller.play();
    send({ playing: true });
    for (const wait of [1500, 4000, 10000, 20000]) {
      send(lost);
      await vi.advanceTimersByTimeAsync(wait);
    }
    send(lost);
    await vi.advanceTimersByTimeAsync(120000);
    expect(providers.file).toHaveBeenCalledTimes(5);
    expect(controller.getState()).toMatchObject({ reconnecting: false, error: lost.error });
  });
  it('waits for the internet and does not start a paused video', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const { controller } = await start();
    send(lost);
    await vi.advanceTimersByTimeAsync(60000);
    expect(providers.file).toHaveBeenCalledTimes(1);
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    window.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(0);
    expect(providers.file).toHaveBeenCalledTimes(2);
    expect(controller.getState().error).toBeNull();
    expect(provider.play).not.toHaveBeenCalled();
  });
  it('does not repeat an error that will not pass', async () => {
    const { controller } = await start();
    send({ error: 'This video cannot be played.', lostConnection: false, playing: false });
    await vi.advanceTimersByTimeAsync(60000);
    expect(providers.file).toHaveBeenCalledTimes(1);
    expect(controller.getState().reconnecting).toBe(false);
  });
});

describe('how often a view is reported', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { Reflect.deleteProperty(window, 'ReactNativeWebView'); vi.useRealTimers(); });
  const reportsAfterSixSeconds = async () => {
    const { controller, reports } = await start();
    void controller.play();
    send({ playing: true });
    watch(0, 4);
    await vi.advanceTimersByTimeAsync(6000);
    return reports.length;
  };

  it('is sooner on a page in an app, which closes without warning', async () => {
    Object.assign(window, { ReactNativeWebView: { postMessage: vi.fn(), injectedObjectJson: () => JSON.stringify(packDetails({ platform: 'android' })) } });
    expect(await reportsAfterSixSeconds()).toBe(1);
  });
  it('is not needed that often on a website', async () => {
    expect(await reportsAfterSixSeconds()).toBe(0);
  });
});
