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
  it('stopt voor het e-mailformulier en speelt daarna verder', async () => {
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

  it('laat het formulier niet omzeilen door vooruit te spoelen', async () => {
    const { controller } = await start({ interrupts: [{ id: 'email', at: 20, repeats: false }] });
    void controller.play();
    send({ playing: true });
    controller.seek(80);
    expect(controller.getState().interrupt).toBe('email');
  });

  it('toont het aanbod pas aan het echte einde, en opnieuw na nog eens kijken', async () => {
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

  it('meldt elke tien procent één keer', async () => {
    const { controller, events } = await start();
    void controller.play();
    send({ playing: true });
    watch(0, 35);
    controller.seek(5);
    watch(5, 35);
    expect(events.filter((event) => event.type === 'milestone').map((event) => event.detail)).toEqual(['10', '20', '30']);
  });

  it('onthoudt de positie en gaat daar verder', async () => {
    const first = await start({ savePosition: true });
    void first.controller.play();
    send({ playing: true });
    watch(0, 42);
    first.controller.detach();
    await start({ savePosition: true });
    expect(vi.mocked(providers.file).mock.lastCall?.[1].startAt).toBe(42);
  });

  it('stuurt bij het weggaan een kijkrapport', async () => {
    const { controller, reports } = await start({ title: 'Les' });
    void controller.play();
    send({ playing: true });
    watch(0, 10);
    controller.detach();
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({ title: 'Les', duration: 100, secondsWatched: 10, percentReached: 10 });
    expect(provider.destroy).toHaveBeenCalled();
  });

  it('meldt een fout bij het laden en kan opnieuw proberen', async () => {
    vi.mocked(providers.file).mockRejectedValueOnce(new Error('Video niet gevonden'));
    const controller = new PlayerController({ source: { type: 'file', id: '/weg.mp4' } });
    controller.attach(document.createElement('div'));
    await controller.load();
    expect(controller.getState().error).toBe('Video niet gevonden');
    controller.retry();
    await controller.load();
    expect(controller.getState().error).toBeNull();
    expect(provider.play).toHaveBeenCalled();
  });
});
