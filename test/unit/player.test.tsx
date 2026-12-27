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
    await waitFor(() => expect(onEmail).toHaveBeenCalledWith('guest@example.com', expect.any(String), { name: 'Guest', timeZone: expect.any(String) }));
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
    expect(onEmail).toHaveBeenCalledWith('guest@example.com', expect.any(String), { name: 'Guest', startsAt, timeZone: expect.any(String) });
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

  it('shows the times in the time zone someone chooses, and remembers it', async () => {
    const onEmail = vi.fn();
    const startsAt = new Date(Date.now() + 3 * 86_400_000).toISOString();
    const at = (timeZone: string) => new Intl.DateTimeFormat('en-GB', { timeStyle: 'short', timeZone }).format(Date.parse(startsAt));
    const props = { src: '/movie.mp4', title: 'Webinar', preset: 'webinar', options: { webinar: { startsAt } }, onEmail };
    const { unmount } = render(<PrestigePlayer {...props} />);
    register();
    await screen.findByRole('timer');
    fireEvent.change(screen.getByLabelText('Time zone'), { target: { value: 'Asia/Tokyo' } });
    expect(document.body.textContent).toContain(at('Asia/Tokyo'));
    unmount();
    render(<PrestigePlayer {...props} videoId="other" options={live} />);
    expect(screen.getByLabelText<HTMLSelectElement>('Time zone').value).toBe('Asia/Tokyo');
    const picker = screen.getByLabelText<HTMLSelectElement>('Choose a time');
    expect(picker.textContent).toContain(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tokyo' }).format(Number(picker.value)));
    register();
    await waitFor(() => expect(onEmail).toHaveBeenLastCalledWith('guest@example.com', 'other', expect.objectContaining({ timeZone: 'Asia/Tokyo' })));
  });

  it('gives the giveaway to those who registered', async () => {
    const giveaway = { enabled: true, headline: 'Checklist', link: '/checklist.pdf' };
    render(<PrestigePlayer src="/movie.mp4" title="Webinar" preset="webinar" options={{ giveaway }} onEmail={() => undefined} />);
    expect(screen.getByText('Free with your registration: Checklist')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Download it' })).toBeNull();
    register();
    expect((await screen.findByRole('link', { name: 'Download it' })).getAttribute('href')).toBe('/checklist.pdf');
  });

  it('keeps a giveaway for the end until the end', async () => {
    render(<PrestigePlayer src="/movie.mp4" title="Webinar" options={{ giveaway: { enabled: true, when: 'end', headline: 'Checklist', link: '/checklist.pdf' } }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Play video: Webinar' }));
    await waitFor(() => expect(providers.file).toHaveBeenCalled());
    act(() => send({ ready: true, duration: 100, playing: true, currentTime: 90 }));
    expect(screen.queryByText('Checklist')).toBeNull();
    act(() => send({ currentTime: 99 }));
    expect(screen.getByText('Checklist')).toBeTruthy();
  });

  it('puts the upsell in the place of the offer after a click, until someone declines', async () => {
    const types: string[] = [];
    const options = { stickyOffer: { enabled: true, headline: 'Join us', link: '#offer' }, upsell: { enabled: true, headline: 'With coaching', link: '#upsell' } };
    render(<PrestigePlayer src="/movie.mp4" title="Webinar" options={options} onEvent={(event) => types.push(event.type)} />);
    fireEvent.click(screen.getByRole('button', { name: 'Play video: Webinar' }));
    await waitFor(() => expect(providers.file).toHaveBeenCalled());
    act(() => send({ ready: true, duration: 100, playing: true, currentTime: 1 }));
    expect(screen.queryByText('With coaching')).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: 'See the offer' }));
    expect(screen.queryByText('Join us')).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: 'Add this too' }));
    fireEvent.click(screen.getByRole('button', { name: 'No thanks' }));
    expect(screen.getByText('Join us')).toBeTruthy();
    expect(types.filter((type) => type.startsWith('upsell'))).toEqual(['upsell-show', 'upsell-click', 'upsell-decline']);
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
  it('registers someone who opens the link from an email, and hides that link', async () => {
    window.history.replaceState(null, '', '/webinar?pp-seat=abc&page=2');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => (String(url).includes('/api/seat/')
      ? Response.json({ videoId: 'seat-webinar', email: 'guest@example.com', name: 'Guest' })
      : Response.json({ id: 'seat-webinar', title: 'Webinar', config: { src: '/movie.mp4', preset: 'webinar' } })));
    render(<RemotePlayer server="https://mail.example.com" id="seat-webinar" />);
    expect(await screen.findByRole('button', { name: 'Play video: Webinar' })).toBeTruthy();
    expect(fetchMock.mock.calls[0]![0]).toBe('https://mail.example.com/api/seat/abc');
    expect(window.location.search).toBe('?page=2');
    window.history.replaceState(null, '', '/');
  });
  it('keeps reporting to the admin when the website measures too', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ id: 'lesson', title: 'Lesson', private: false, config: { src: '/movie.mp4' } }));
    const beacon = vi.fn((_url: string) => true);
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator) as Navigator, { sendBeacon: beacon }));
    const own = { onEvent: vi.fn(), onReport: vi.fn() };
    const { unmount } = render(<RemotePlayer server={server} id="lesson" analytics={[own]} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Play video: Lesson' }));
    await waitFor(() => expect(providers.file).toHaveBeenCalled());
    act(() => { send({ playing: true, duration: 100 }); for (let time = 0; time <= 12; time += 0.5) send({ currentTime: time }); });
    unmount();
    await waitFor(() => expect(own.onReport).toHaveBeenCalled());
    expect(own.onEvent).toHaveBeenCalledWith(expect.objectContaining({ type: 'watched', detail: '10', title: 'Lesson' }));
    expect([...beacon.mock.calls, ...fetchMock.mock.calls].map(([url]) => String(url))).toContain(`${server}/api/views`);
    vi.unstubAllGlobals();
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

describe('real broadcast', () => {
  const settings = { questions: true, startsAt: new Date(Date.now() + 3_600_000).toISOString() };

  it('waits with a countdown, plays the stream once it is on air and closes when it is over', async () => {
    let status: { state: 'waiting' | 'live' | 'over'; src?: string } = { state: 'waiting' };
    const getBroadcast = vi.fn(async () => status);
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      render(<PrestigePlayer title="Question evening" getBroadcast={getBroadcast} options={{ broadcast: { enabled: true, pollSeconds: 3, ...settings } }} />);
      expect(await screen.findByText('The broadcast starts soon')).toBeTruthy();
      expect(screen.getByRole('timer')).toBeTruthy();
      expect(providers.file).not.toHaveBeenCalled();
      status = { state: 'live', src: '/live.mp4' };
      await act(() => vi.advanceTimersByTimeAsync(3100));
      await waitFor(() => expect(providers.file).toHaveBeenCalledTimes(1));
      act(() => send({ ready: true, playing: true }));
      expect(await screen.findByText('Live')).toBeTruthy();
      expect(screen.queryByRole('slider', { name: 'Position in the video' })).toBeNull();
      // The stream breaks: no error for the viewer, and the same stream is loaded again.
      act(() => send({ error: 'The connection was lost while loading.', playing: false }));
      expect(screen.queryByRole('alert')).toBeNull();
      await act(() => vi.advanceTimersByTimeAsync(4100));
      await waitFor(() => expect(providers.file).toHaveBeenCalledTimes(2));
      status = { state: 'over' };
      await act(() => vi.advanceTimersByTimeAsync(3100));
      expect(await screen.findByText('The broadcast is over')).toBeTruthy();
      expect(screen.queryByLabelText('Your question')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('sends a question to the host and keeps it out of the events', async () => {
    const onQuestion = vi.fn();
    const onEvent = vi.fn();
    render(<PrestigePlayer title="Question evening" videoId="evening" getBroadcast={async () => ({ state: 'waiting' })} onQuestion={onQuestion} onEvent={onEvent}
      options={{ broadcast: { enabled: true, ...settings } }} />);
    const field = await screen.findByLabelText('Your question');
    fireEvent.submit(field);
    expect(screen.getByRole('alert').textContent).toBe('Type your question first.');
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Sam' } });
    fireEvent.change(field, { target: { value: 'Does this work with my mailbox?' } });
    fireEvent.submit(field);
    await waitFor(() => expect(screen.getByRole('status', { name: '' }).textContent).toContain('The picture appears by itself'));
    await waitFor(() => expect(screen.getByText('Your question was sent.')).toBeTruthy());
    expect(onQuestion).toHaveBeenCalledWith({ question: 'Does this work with my mailbox?', name: 'Sam', videoId: 'evening', page: window.location.href });
    expect((field as HTMLTextAreaElement).value).toBe('');
    expect(JSON.stringify(onEvent.mock.calls)).not.toContain('mailbox');
  });

  it('asks for a stream or a status', () => {
    render(<PrestigePlayer options={{ broadcast: { enabled: true } }} />);
    expect(screen.getByRole('alert').textContent).toBe('Provide a src or mediaId.');
  });
});

describe('reactions from an earlier session', () => {
  const reactions = { enabled: true, note: 'Reactions from the session of 2 February', visible: 2, items: [
    { at: 5, name: 'Sam', text: 'Clear so far' }, { at: '0:12', text: 'Which tool is that?' }, { at: 20, name: 'Kim', text: 'Works here too' },
  ] };

  it('shows each one from its own moment, under a line that says where they come from', async () => {
    render(<PrestigePlayer src="/movie.mp4" title="Recording" options={{ reactions }} />);
    expect(screen.getByText('Reactions from the session of 2 February')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Play video: Recording' }));
    await waitFor(() => expect(providers.file).toHaveBeenCalled());
    act(() => send({ ready: true, duration: 100, playing: true }));
    act(() => send({ currentTime: 6 }));
    expect(screen.getByText('Clear so far')).toBeTruthy();
    expect(screen.queryByText('Which tool is that?')).toBeNull();
    act(() => send({ currentTime: 21 }));
    expect(screen.queryByText('Clear so far')).toBeNull();
    expect(screen.getByText('Works here too')).toBeTruthy();
  });

  it('shows nothing without reactions, and never without the line', () => {
    const { container, rerender } = render(<PrestigePlayer src="/movie.mp4" options={{ reactions: { enabled: true, items: [] } }} />);
    expect(container.querySelector('.pp-reactions')).toBeNull();
    rerender(<PrestigePlayer src="/movie.mp4" options={{ reactions: { enabled: true, note: ' ', items: reactions.items } }} />);
    expect(screen.getByText('Reactions from an earlier session')).toBeTruthy();
  });
});
