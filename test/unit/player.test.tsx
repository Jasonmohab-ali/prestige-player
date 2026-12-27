import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { providers } from '../../src/core/providers';
import type { ProviderOptions } from '../../src/core/providers/types';
import { PrestigePlayer } from '../../src/react/PrestigePlayer';
import { RemotePlayer } from '../../src/react/RemotePlayer';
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
  it('loads nothing from the video service without consent', async () => {
    render(<PrestigePlayer src="/movie.mp4" title="Movie" consent={false} />);
    expect(providers.file).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Accept and load' }));
    fireEvent.click(screen.getByRole('button', { name: 'Play video: Movie' }));
    await waitFor(() => expect(providers.file).toHaveBeenCalled());
  });

  it('asks for a valid email address and passes it on', async () => {
    const onEmail = vi.fn();
    render(<StrictMode><PrestigePlayer src="/movie.mp4" title="Movie" videoId="lesson-1" options={email} onEmail={onEmail} /></StrictMode>);
    fireEvent.click(screen.getByRole('button', { name: 'Play video: Movie' }));
    const input = await screen.findByLabelText('Email address');
    fireEvent.change(input, { target: { value: 'wrong' } });
    fireEvent.submit(input);
    expect(screen.getByRole('alert').textContent).toContain('valid email address');
    fireEvent.change(input, { target: { value: 'viewer@example.com' } });
    fireEvent.submit(input);
    await waitFor(() => expect(onEmail).toHaveBeenCalledWith('viewer@example.com', 'lesson-1'));
    await waitFor(() => expect(screen.queryByLabelText('Email address')).toBeNull());
  });

  it('speaks Dutch when the video asks for it', async () => {
    render(<PrestigePlayer src="/movie.mp4" title="Film" language="nl" options={email} />);
    fireEvent.click(screen.getByRole('button', { name: 'Video afspelen: Film' }));
    expect(await screen.findByLabelText('E-mailadres')).toBeTruthy();
    expect(screen.getByText('Vul je e-mailadres in om te kijken')).toBeTruthy();
  });

  it('keeps the form open when saving fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(<PrestigePlayer src="/movie.mp4" title="Movie" options={email} onEmail={() => Promise.reject(new Error('stuk'))} />);
    fireEvent.click(screen.getByRole('button', { name: 'Play video: Movie' }));
    const input = await screen.findByLabelText('Email address');
    fireEvent.change(input, { target: { value: 'viewer@example.com' } });
    fireEvent.submit(input);
    expect((await screen.findByRole('alert')).textContent).toContain('failed');
  });

  it('skips the form for a known viewer', async () => {
    render(<PrestigePlayer src="/movie.mp4" title="Movie" options={email} viewer={{ email: 'bekend@example.com' }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Play video: Movie' }));
    await waitFor(() => expect(providers.file).toHaveBeenCalled());
    expect(screen.queryByLabelText('Email address')).toBeNull();
  });

  it('shows an offer without letting a dangerous link through', async () => {
    render(<PrestigePlayer src="/movie.mp4" title="Movie" options={{ callToAction: { enabled: true, at: 100, headline: 'Offer', link: 'javascript:alert(1)' } }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Play video: Movie' }));
    await waitFor(() => expect(send).toBeDefined());
    await waitFor(() => { send({ ready: true, duration: 10, playing: true }); send({ currentTime: 10, playing: false, ended: true }); expect(screen.getByText('Offer')).toBeTruthy(); });
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('takes the video from the media library and reports an unknown id', () => {
    const { rerender } = render(<PrestigeProvider media={{ intro: { src: '/movie.mp4', title: 'Introduction' } }}><PrestigePlayer mediaId="intro" /></PrestigeProvider>);
    expect(screen.getByRole('region', { name: 'Introduction' })).toBeTruthy();
    rerender(<PrestigeProvider media={{}}><PrestigePlayer mediaId="intro" /></PrestigeProvider>);
    expect(screen.getByRole('alert').textContent).toContain('intro');
  });
});

describe('uiterlijk', () => {
  it('shows the chosen loading indicator and watermark', async () => {
    const { container } = render(<PrestigePlayer src="/movie.mp4" title="Movie" viewer={{ email: 'viewer@example.com' }}
      options={{ style: { loader: 'dots', playShape: 'wide' }, watermark: { enabled: true, image: '/merk.svg', position: 'center' } }} />);
    expect(container.querySelector('.pp-start')?.getAttribute('data-shape')).toBe('wide');
    fireEvent.click(screen.getByRole('button', { name: 'Play video: Movie' }));
    await waitFor(() => expect(container.querySelectorAll('.pp-loader[data-kind="dots"] i')).toHaveLength(3));
    const mark = container.querySelector('.pp-watermark');
    expect(mark?.getAttribute('data-position')).toBe('center');
    expect(mark?.querySelector('img')?.getAttribute('src')).toBe('/merk.svg');
    expect(mark?.textContent).toBe('viewer@example.com');
  });
  it('repeats only the chosen part as a preview', async () => {
    render(<PrestigePlayer src="/movie.mp4" title="Movie" mutedPreview previewSeconds={5} />);
    await waitFor(() => expect(providers.file).toHaveBeenCalled());
    const provider = await vi.mocked(providers.file).mock.results[0]!.value;
    send({ ready: true, duration: 60, playing: true, currentTime: 4 });
    expect(provider.seek).not.toHaveBeenCalled();
    send({ currentTime: 5.1 });
    expect(provider.seek).toHaveBeenCalledWith(0);
  });
});

describe('webinar', () => {
  const register = () => {
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Guest' } });
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'guest@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Register' }));
  };

  it('asks for a registration before anything plays, and only once', async () => {
    const onEmail = vi.fn();
    const { unmount } = render(<StrictMode><PrestigePlayer src="/movie.mp4" title="Webinar" preset="webinar" onEmail={onEmail} /></StrictMode>);
    expect(screen.queryByRole('button', { name: /Play video/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Register' }));
    expect(screen.getByRole('alert').textContent).toBe('Enter your name.');
    register();
    await waitFor(() => expect(onEmail).toHaveBeenCalledWith('guest@example.com', expect.any(String), { name: 'Guest' }));
    await waitFor(() => expect(providers.file).toHaveBeenCalled());
    unmount();
    render(<PrestigePlayer src="/movie.mp4" title="Webinar" preset="webinar" onEmail={onEmail} />);
    expect(screen.getByRole('button', { name: 'Play video: Webinar' })).toBeTruthy();
  });

  it('counts down to the start and then plays', async () => {
    const startsAt = new Date(Date.now() + 1500).toISOString();
    render(<PrestigePlayer src="/movie.mp4" title="Webinar" preset="webinar" options={{ webinar: { startsAt } }} onEmail={() => undefined} />);
    register();
    await screen.findByRole('timer');
    expect(providers.file).not.toHaveBeenCalled();
    await waitFor(() => expect(providers.file).toHaveBeenCalled(), { timeout: 4000 });
    expect(screen.queryByRole('timer')).toBeNull();
  });

  it('shows the brand on the registration and the countdown', () => {
    const look = { theme: 'light', logo: '/logo.svg', hostName: 'Anna', hostRole: 'Trainer', hostImage: '/anna.jpg', timer: 'boxes', timerColor: '#0a7a3c' } as const;
    const { container, unmount } = render(<PrestigePlayer src="/movie.mp4" title="Webinar" preset="webinar" options={{ style: { brandColor: '#ffffff' }, webinar: { ...look, headline: 'Learn it', text: 'In one hour.' } }} />);
    const form = screen.getByRole('form', { name: 'Learn it' });
    expect(form.style.getPropertyValue('--pp-screen')).toBe('#ffffff');
    expect(form.style.getPropertyValue('--pp-action'), 'a white button would disappear on white').toBe('#000000');
    expect([...container.querySelectorAll('.pp-intro img')].map((image) => image.getAttribute('src'))).toEqual(['/logo.svg', '/anna.jpg']);
    expect(form.textContent).toContain('In one hour.');
    unmount();
    const startsAt = new Date(Date.now() + 3_600_000).toISOString();
    render(<PrestigePlayer src="/movie.mp4" title="Webinar" preset="webinar" viewer={{ email: 'guest@example.com' }} options={{ webinar: { ...look, startsAt } }} />);
    expect(screen.getByRole('group', { name: 'Webinar' }).textContent).toContain('Anna');
    expect(screen.getByRole('timer').dataset.timer).toBe('boxes');
    expect(screen.getByRole('timer').textContent, 'no days when there are none left').not.toContain('days');
  });

  it('picks readable text for a background of your own', () => {
    render(<PrestigePlayer src="/movie.mp4" preset="webinar" options={{ webinar: { headline: 'Learn it', background: '#ffcf24' } }} />);
    expect(screen.getByRole('form', { name: 'Learn it' }).style.getPropertyValue('--pp-ink')).toBe('#000000');
  });

  const live = { webinar: { schedule: 'choice', times: '', soon: true, live: true } } as const;

  it('lets people choose a session and passes it on', async () => {
    const onEmail = vi.fn();
    const props = { src: '/movie.mp4', title: 'Webinar', preset: 'webinar', options: live, onEmail };
    const { unmount } = render(<PrestigePlayer {...props} />);
    const picker = screen.getByLabelText<HTMLSelectElement>('Choose a time');
    const startsAt = new Date(Number(picker.value)).toISOString();
    register();
    await screen.findByRole('timer');
    expect(onEmail).toHaveBeenCalledWith('guest@example.com', expect.any(String), { name: 'Guest', startsAt });
    expect(screen.getByText('Recorded training')).toBeTruthy();
    unmount();
    render(<PrestigePlayer {...props} />);
    expect(screen.getByRole('timer')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Choose another time' }));
    expect(screen.queryByLabelText('Email address')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Register' }));
    await screen.findByRole('timer');
    expect(onEmail).toHaveBeenCalledTimes(2);
  });

  it('keeps saying that a session is a recording, also without a text of your own', async () => {
    const startsAt = new Date(Date.now() - 30_000).toISOString();
    render(<PrestigePlayer src="/movie.mp4" title="Webinar" preset="webinar" viewer={{ email: 'guest@example.com' }} options={{ webinar: { startsAt, live: true, recordingNote: ' ' } }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Join now' }));
    await waitFor(() => expect(providers.file).toHaveBeenCalled());
    act(() => send({ ready: true, duration: 100, playing: true, currentTime: 30 }));
    expect(screen.getByText('Recorded training')).toBeTruthy();
    expect(screen.queryByRole('slider', { name: 'Position in the video' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Pause' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Mute' })).toBeTruthy();
  });

  it('offers another time or the recording when the session is over', async () => {
    const startsAt = new Date(Date.now() - 3_600_000).toISOString();
    localStorage.setItem('prestige:registered:old', JSON.stringify({ email: 'guest@example.com', startsAt }));
    render(<PrestigePlayer src="/movie.mp4" title="Webinar" videoId="old" preset="webinar" options={{ webinar: { ...live.webinar, replay: true } }} />);
    await waitFor(() => expect(providers.file).toHaveBeenCalled());
    act(() => send({ ready: true, duration: 100 }));
    expect(screen.getByText('This session is over')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Choose another time' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Watch the recording' }));
    act(() => send({ playing: true, currentTime: 1 }));
    expect(screen.getByRole('slider', { name: 'Position in the video' })).toBeTruthy();
  });

  it('shows the offer from its moment on and keeps it', async () => {
    const types: string[] = [];
    render(<PrestigePlayer src="/movie.mp4" title="Webinar" options={{ stickyOffer: { enabled: true, at: '0:30', headline: 'Join us', link: '/offer' } }} onEvent={(event) => types.push(event.type)} />);
    fireEvent.click(screen.getByRole('button', { name: 'Play video: Webinar' }));
    await waitFor(() => expect(providers.file).toHaveBeenCalled());
    act(() => send({ ready: true, duration: 100, playing: true, currentTime: 29 }));
    expect(screen.queryByText('Join us')).toBeNull();
    act(() => send({ currentTime: 30 }));
    expect(screen.getByRole('link', { name: 'See the offer' }).getAttribute('href')).toBe('/offer');
    act(() => send({ currentTime: 5 }));
    expect(screen.getByText('Join us')).toBeTruthy();
    expect(types.filter((type) => type === 'offer-show')).toHaveLength(1);
  });
});

describe('RemotePlayer', () => {
  const server = 'https://video.example.com';
  it('shows the video with the style from the admin', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({ id: 'lesson', title: 'Lesson', private: false, config: { src: '/movie.mp4', preset: { style: { radius: 30 } } } }));
    render(<RemotePlayer server={`${server}/`} id="lesson" />);
    const region = await screen.findByRole('region', { name: 'Lesson' });
    expect(region.style.getPropertyValue('--pp-radius')).toBe('30px');
    expect(fetchMock.mock.calls[0]![0]).toBe(`${server}/api/player/lesson`);
  });
  it('lets viewers try again after an error', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(Response.json({ error: 'Video not found.' }, { status: 404 }))
      .mockResolvedValue(Response.json({ id: 'lesson', title: 'Lesson', private: false, config: { src: '/movie.mp4' } }));
    render(<RemotePlayer server={server} id="lesson" />);
    expect((await screen.findByRole('alert')).textContent).toContain('Video not found.');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('region', { name: 'Lesson' })).toBeTruthy();
  });
});

describe('VideoReport', () => {
  it('names the point where most viewers drop off', () => {
    const retention = Array.from({ length: 100 }, (_, index) => (index < 40 ? 10 : 4));
    const { container } = render(<VideoReport stats={{ videoId: 'a', title: 'Lesson', views: 10, secondsWatched: 600, duration: 100, averagePercent: 64, retention }} />);
    expect(container.textContent).toMatch(/40|0:40/);
  });
});
