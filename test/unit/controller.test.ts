import { beforeEach, describe, expect, it, vi } from 'vitest';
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

async function start(options: Partial<ControllerOptions> = {}) {
  const events: PlayerEvent[] = [];
  const reports: ViewReport[] = [];
  const controller = new PlayerController({
    source: { type: 'file', id: '/film.mp4' }, onEvent: (event) => events.push(event),
    analytics: [{ onReport: (report) => reports.push(report) }], ...options,
  });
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

describe('real broadcast', () => {
  const broadcast = async (options: Partial<ControllerOptions> = {}) => {
    const onBroadcast = vi.fn();
    const started = await start({ broadcast: true, onBroadcast, ...options });
    // A live stream reports the end of what it has so far as its length.
    send({ duration: 12 });
    return { ...started, onBroadcast };
  };

  it('cannot be paused, searched or sped up, and does not follow a clock', async () => {
    const { controller } = await broadcast({ liveStart: Date.now() - 40_000 });
    void controller.play();
    send({ playing: true });
    watch(0, 5);
    controller.toggle();
    controller.seek(2);
    controller.setRate(2);
    expect(provider.pause).not.toHaveBeenCalled();
    expect(provider.seek).not.toHaveBeenCalled();
    expect(controller.getState()).toMatchObject({ live: true, rate: 1, interrupt: null });
  });

  it('counts watch time without inventing percentages', async () => {
    const { controller, types, events, reports } = await broadcast();
    void controller.play();
    send({ playing: true });
    watch(0, 30);
    expect(types()).not.toContain('milestone');
    expect(types()).not.toContain('watched');
    expect(events.every((event) => event.percent === 0 && Number.isFinite(event.duration))).toBe(true);
    controller.detach();
    expect(reports.at(-1)).toMatchObject({ secondsWatched: 30, percentReached: 0, duration: 0 });
  });

  it('reports the end and a broken stream instead of showing its own end screen', async () => {
    const { controller, types, onBroadcast } = await broadcast();
    void controller.play();
    send({ playing: true });
    send({ error: 'The connection was lost while loading.', playing: false });
    expect(onBroadcast).toHaveBeenLastCalledWith('error');
    send({ ended: true });
    expect(onBroadcast).toHaveBeenLastCalledWith('ended');
    expect(types()).not.toContain('milestone');
    expect(controller.getState().interrupt).toBeNull();
  });
});
