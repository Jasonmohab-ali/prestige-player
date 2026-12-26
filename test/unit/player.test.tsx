import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { providers } from '../../src/core/providers';
import type { ProviderOptions } from '../../src/core/providers/types';
import { PrestigePlayer } from '../../src/react/PrestigePlayer';
import { PrestigeProvider } from '../../src/react/context';
import { VideoReport } from '../../src/react/VideoReport';

let send: ProviderOptions['onChange'];
beforeEach(() => {
  localStorage.clear();
  vi.spyOn(providers, 'file').mockImplementation(async (_mount, options) => {
    send = options.onChange;
    return {
      video: document.createElement('video'), play: vi.fn(), pause: vi.fn(), seek: vi.fn(), setVolume: vi.fn(), setMuted: vi.fn(),
      setRate: vi.fn(), setQuality: vi.fn(), setNativeCaption: vi.fn(), destroy: vi.fn(),
    };
  });
});
afterEach(cleanup);

const email = { emailCapture: { enabled: true, at: 0 } };

describe('PrestigePlayer', () => {
  it('laadt niets van de videodienst zonder toestemming', async () => {
    render(<PrestigePlayer src="/film.mp4" title="Film" consent={false} />);
    expect(providers.file).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Accepteren en laden' }));
    fireEvent.click(screen.getByRole('button', { name: 'Video afspelen: Film' }));
    await waitFor(() => expect(providers.file).toHaveBeenCalled());
  });

  it('vraagt een geldig e-mailadres en geeft het door', async () => {
    const onEmail = vi.fn();
    render(<StrictMode><PrestigePlayer src="/film.mp4" title="Film" videoId="les-1" options={email} onEmail={onEmail} /></StrictMode>);
    fireEvent.click(screen.getByRole('button', { name: 'Video afspelen: Film' }));
    const input = await screen.findByLabelText('E-mailadres');
    fireEvent.change(input, { target: { value: 'fout' } });
    fireEvent.submit(input);
    expect(screen.getByRole('alert').textContent).toContain('geldig e-mailadres');
    fireEvent.change(input, { target: { value: 'kijker@voorbeeld.nl' } });
    fireEvent.submit(input);
    await waitFor(() => expect(onEmail).toHaveBeenCalledWith('kijker@voorbeeld.nl', 'les-1'));
    await waitFor(() => expect(screen.queryByLabelText('E-mailadres')).toBeNull());
  });

  it('houdt het formulier open als opslaan mislukt', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(<PrestigePlayer src="/film.mp4" title="Film" options={email} onEmail={() => Promise.reject(new Error('stuk'))} />);
    fireEvent.click(screen.getByRole('button', { name: 'Video afspelen: Film' }));
    const input = await screen.findByLabelText('E-mailadres');
    fireEvent.change(input, { target: { value: 'kijker@voorbeeld.nl' } });
    fireEvent.submit(input);
    expect((await screen.findByRole('alert')).textContent).toContain('lukte niet');
  });

  it('slaat het formulier over bij een bekende kijker', async () => {
    render(<PrestigePlayer src="/film.mp4" title="Film" options={email} viewer={{ email: 'bekend@voorbeeld.nl' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Video afspelen: Film' }));
    await waitFor(() => expect(providers.file).toHaveBeenCalled());
    expect(screen.queryByLabelText('E-mailadres')).toBeNull();
  });

  it('toont een aanbod zonder een gevaarlijke link door te laten', async () => {
    render(<PrestigePlayer src="/film.mp4" title="Film" options={{ callToAction: { enabled: true, at: 100, headline: 'Aanbod', link: 'javascript:alert(1)' } }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Video afspelen: Film' }));
    await waitFor(() => expect(send).toBeDefined());
    await waitFor(() => { send({ ready: true, duration: 10, playing: true }); send({ currentTime: 10, playing: false, ended: true }); expect(screen.getByText('Aanbod')).toBeTruthy(); });
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('haalt de video uit de mediabibliotheek en meldt een onbekend id', () => {
    const { rerender } = render(<PrestigeProvider media={{ intro: { src: '/film.mp4', title: 'Introductie' } }}><PrestigePlayer mediaId="intro" /></PrestigeProvider>);
    expect(screen.getByRole('region', { name: 'Introductie' })).toBeTruthy();
    rerender(<PrestigeProvider media={{}}><PrestigePlayer mediaId="intro" /></PrestigeProvider>);
    expect(screen.getByRole('alert').textContent).toContain('intro');
  });
});

describe('VideoReport', () => {
  it('noemt het punt waar de meeste kijkers afhaken', () => {
    const retention = Array.from({ length: 100 }, (_, index) => (index < 40 ? 10 : 4));
    const { container } = render(<VideoReport stats={{ videoId: 'a', title: 'Les', views: 10, secondsWatched: 600, duration: 100, averagePercent: 64, retention }} />);
    expect(container.textContent).toMatch(/40|0:40/);
  });
});
