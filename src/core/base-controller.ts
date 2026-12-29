import { CONNECTION_LOST, type Provider } from './providers/types';
import { cueAt, cleanCueText, parseCaptions } from './captions';
import type { Opening, Platform } from './platform';
import { sourceKey } from './source';
import { loadPosition, loadPreferences, loadReached, savePosition, savePreferences, saveReached } from './storage';
import { parseTime, percentOf } from './time';
import { WatchTracker } from './watch-tracker';
import type {
  AnalyticsAdapter, CaptionOption, CaptionTrack, Cue, MediaState, Performance, PlayerEvent, PlayerEventType, VideoSource, ViewReport,
} from './types';

export interface PlayerState extends MediaState {
  /** The player is on the page and is loading the source. */
  loading: boolean;
  /** Play has been pressed at least once. */
  started: boolean;
  /** The muted preview is running. */
  previewing: boolean;
  captions: CaptionOption[];
  caption: string | null;
  cueText: string;
  /** Screen over the video that has to be handled first, such as the email form. */
  interrupt: string | null;
  /** Furthest moment watched, in seconds. With noSkipAhead viewers cannot get past it. */
  reached: number;
  /** The video follows the clock, so viewers cannot pause or seek. */
  live: boolean;
  /** Temporarily plays at double speed, for as long as a finger or key is held down. */
  fast: boolean;
  /** The connection was lost and the player keeps trying by itself. */
  reconnecting: boolean;
  /** The browser blocked starting; the viewer has to click in the video itself. */
  needsDirectTap: boolean;
}

export interface Interrupt {
  id: string;
  /** Moment in percent, 0 to 100. */
  at: number;
  /** Comes back when the viewer watches the video again. */
  repeats: boolean;
  /** Shows right away instead of after pressing play. */
  immediate?: boolean;
}

export interface ControllerOptions {
  source: VideoSource;
  /** Name in analytics and saved position. Derived from the source by default. */
  videoId?: string;
  title?: string;
  captions?: CaptionTrack[];
  interrupts?: Interrupt[];
  autoplay?: boolean;
  mutedPreview?: boolean;
  previewSeconds?: number;
  previewCaptions?: boolean;
  playsInline?: boolean;
  performance?: Performance;
  savePosition?: boolean;
  captionsOnByDefault?: boolean;
  noSkipAhead?: boolean;
  /** Moment in milliseconds at which the video is at its beginning. Everybody then watches along with the clock. */
  liveStart?: number | null;
  hideYoutubeUi?: boolean;
  onEnd?: 'stop' | 'restart' | 'loop';
  /** Fetches an access token for private Cloudflare videos. */
  getToken?: () => Promise<string>;
  analytics?: AnalyticsAdapter[];
  /** Who is watching, for the view report. */
  viewer?: string;
  onEvent?: (event: PlayerEvent) => void;
}

const INITIAL: PlayerState = {
  loading: false, started: false, previewing: false, ready: false, playing: false, buffering: false, ended: false,
  currentTime: 0, duration: 0, buffered: 0, volume: 1, muted: false, rate: 1, qualities: [], quality: -1,
  nativeCaptions: [], captions: [], caption: null, cueText: '', interrupt: null, reached: 0, live: false, fast: false, reconnecting: false, needsDirectTap: false,
  capabilities: { rate: true, pip: false, quality: false }, mark: null, error: null, lostConnection: false,
};
const REPORT_INTERVAL = 15000;
const REPORT_INTERVAL_IN_APP = 5000;
const START_TIMEOUT = 4000;
const FINISHED_PERCENT = 97;
const FAST_RATE = 2;
/** Waiting time before each new attempt after a lost connection, in milliseconds. */
const RECONNECT_DELAYS = [1500, 4000, 10000, 20000];
/** Parts of the video, in percent, that count once they were really watched. Google Analytics uses the same steps, up to 75. */
const WATCHED_STEPS = [10, 25, 50, 75, 90];
/** Seconds a player may report ahead of the clock before it counts as skipping. */
const SKIP_MARGIN = 2;
/** Seconds a live session may differ from the clock before the video is moved. */
const LIVE_MARGIN = 4;
/** Gives a slow connection time to load before the next correction. */
const LIVE_PAUSE = 15000;

/** Screen for when a live session is over. */
export const OVER_INTERRUPT = 'over';

const active: BaseController[] = [];

/** The player that was last active, or the one with the requested id. */
export function findActive(videoId?: string): BaseController | undefined {
  return videoId ? active.find((player) => player.videoId === videoId) : active.at(-1);
}

/** Controls one player, independent of React and of where it runs. `Place` is where the picture goes: an element on a web page, or the video view of an app. */
export class BaseController<Place = unknown> {
  readonly videoId: string;
  sessionId = '';
  private options: ControllerOptions;
  private state: PlayerState = INITIAL;
  private identity: string | undefined;
  private readonly subscribers = new Set<() => void>();
  protected place: Place | null = null;
  protected provider: Provider | null = null;
  private opening: Opening | null = null;
  private loadingPromise: Promise<void> | null = null;
  private generation = 0;
  private wantsPlay = false;
  private startTimer: ReturnType<typeof setTimeout> | undefined;
  private reportTimer: ReturnType<typeof setTimeout> | undefined;
  private tracker = new WatchTracker();
  private milestone = 0;
  private watchedStep = 0;
  private lastSaved = 0;
  /** Moment of the last position report during playback, to tell watching from skipping. */
  private lastTick = 0;
  private lastAligned = 0;
  /** Speed to go back to after playing fast. */
  private normalRate = 1;
  private reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  private attempts = 0;
  private playAfterReconnect = false;
  /** The viewer watches the recording at their own pace after the live session. */
  private released = false;
  private handled = new Set<string>();
  private cues: Cue[] = [];
  private captionLoad: AbortController | null = null;
  private stopCueListener: (() => void) | null = null;
  private stopWatching: (() => void) | null = null;

  constructor(options: ControllerOptions, private readonly platform: Platform<Place>) {
    this.options = options;
    this.videoId = options.videoId ?? sourceKey(options.source);
    this.state = { ...INITIAL, captions: this.externalCaptions() };
  }

  getState = (): PlayerState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.subscribers.add(listener);
    return () => this.subscribers.delete(listener);
  };

  /** Settings that may change during playback. The source itself is not one of them. */
  update(options: Partial<Omit<ControllerOptions, 'source' | 'videoId'>>): void {
    if ('liveStart' in options && options.liveStart !== this.options.liveStart) this.released = false;
    this.options = { ...this.options, ...options };
    if (this.place) this.set({ live: this.isLive });
  }

  /** Tells who is watching, for example after filling in the email form. Lasts until the page closes. */
  identify(viewer: string): void {
    this.identity = viewer;
  }

  /** The video element on a web page, where there is one. */
  get video(): HTMLVideoElement | null {
    return this.provider?.video ?? null;
  }

  attach(place: Place): void {
    this.place = place;
    this.sessionId = this.platform.newId();
    this.tracker = new WatchTracker();
    this.handled = new Set();
    this.milestone = 0;
    this.watchedStep = 0;
    this.released = false;
    this.attempts = 0;
    this.cues = [];
    active.push(this);
    const preferences = loadPreferences();
    this.state = {
      ...INITIAL,
      captions: this.externalCaptions(),
      volume: preferences.volume ?? 1,
      muted: preferences.muted ?? false,
      rate: this.allowedRate(preferences.rate ?? 1),
      reached: this.options.noSkipAhead ? loadReached(this.videoId) : 0,
      live: this.isLive,
    };
    this.notify();
    this.stopWatching = this.platform.watch({
      leave: () => this.leave(),
      online: () => {
        this.attempts = 0;
        if (this.state.error && this.state.lostConnection) this.reconnect();
      },
    });
    this.applyDefaultCaption();

    const first = (this.options.interrupts ?? []).find((item) => item.immediate);
    if (first) {
      this.set({ interrupt: first.id });
    } else if (this.options.mutedPreview) {
      this.set({ previewing: true, muted: true });
      this.startPlayback();
    } else if (this.options.autoplay) {
      void this.play();
    } else if (this.options.performance === 'playback' || this.isLive) {
      // A live session needs the length of the video to know whether it is still going on.
      void this.load();
    }
  }

  detach(): void {
    this.leave();
    this.generation += 1;
    this.stopWatching?.();
    this.stopWatching = null;
    this.captionLoad?.abort();
    this.stopCueListener?.();
    clearTimeout(this.startTimer);
    clearTimeout(this.reconnectTimer);
    clearInterval(this.reportTimer);
    this.reportTimer = undefined;
    this.provider?.destroy();
    this.provider = null;
    this.opening?.remove();
    this.opening = null;
    this.loadingPromise = null;
    this.place = null;
    this.wantsPlay = false;
    const index = active.indexOf(this);
    if (index >= 0) active.splice(index, 1);
  }

  /** Loads the source ahead of time, for example when the pointer moves over the player. */
  load(): Promise<void> {
    // A pointer can already be over the player before it is attached; remembering that empty attempt would block the real one.
    if (!this.place) return Promise.resolve();
    this.loadingPromise ??= this.createProvider();
    return this.loadingPromise;
  }

  play(): Promise<void> | void {
    if (this.state.interrupt) return;
    this.makeActive();
    if (this.state.previewing) return this.leavePreview();
    if (this.state.ended) {
      this.replay();
      return;
    }
    this.set({ started: true });
    if (this.findInterrupt(this.percent)) return this.checkInterrupts(this.percent);
    return this.startPlayback();
  }

  pause(): void {
    this.wantsPlay = false;
    clearTimeout(this.startTimer);
    this.provider?.pause();
    this.set({ buffering: false });
  }

  toggle(): void {
    if (!this.state.previewing && (this.state.playing || this.wantsPlay)) {
      if (!this.isLive) this.pause();
    }
    else void this.play();
  }

  replay(): void {
    if (this.isLive) return;
    for (const item of this.options.interrupts ?? []) if (item.repeats) this.handled.delete(item.id);
    this.set({ ended: false, interrupt: null, started: true });
    this.seek(0);
    this.startPlayback();
  }

  seek(value: number | string): void {
    const parsed = parseTime(value);
    if (parsed === null || this.isLive) return;
    this.makeActive();
    const wanted = this.state.duration > 0 ? Math.min(parsed, this.state.duration) : parsed;
    const time = this.options.noSkipAhead ? Math.min(wanted, this.state.reached) : wanted;
    if (time < wanted && Math.abs(time - this.state.currentTime) < 1) return;
    this.tracker.break();
    this.set({ currentTime: time, ended: false });
    if (this.provider) this.provider.seek(time);
    else void this.load();
    this.updateCue();
    this.emit('seek');
    if (this.state.started) this.checkInterrupts(this.percent);
  }

  /** Jumps to a moment and continues playing, as when clicking a chapter or timestamp. */
  jump(value: number | string, title?: string): void {
    if (this.isLive) return;
    if (this.state.previewing) this.set({ previewing: false });
    this.set({ started: true });
    this.seek(value);
    if (title) this.emit('chapter', title);
    if (this.state.muted && this.options.mutedPreview) this.setMuted(false);
    if (!this.state.interrupt) this.startPlayback();
  }

  skip(seconds: number): void {
    this.seek(Math.max(0, this.state.currentTime + seconds));
  }

  setVolume(volume: number): void {
    const value = Math.min(1, Math.max(0, volume));
    this.set({ volume: value, muted: value === 0 });
    this.provider?.setVolume(value);
    this.provider?.setMuted(value === 0);
    savePreferences({ volume: value, muted: value === 0 });
  }

  setMuted(muted: boolean): void {
    this.set({ muted });
    this.provider?.setMuted(muted);
    if (!muted && this.state.volume === 0) this.setVolume(0.5);
    savePreferences({ muted });
  }

  setRate(wanted: number): void {
    const rate = this.allowedRate(wanted);
    this.set({ rate, fast: false });
    this.provider?.setRate(rate);
    savePreferences({ rate });
  }

  /** Whether double speed makes sense now; not without skipping ahead, during a live session or with a source that has one speed. */
  get canPlayFast(): boolean {
    const { playing, previewing, interrupt, rate, capabilities, fast } = this.state;
    return fast || (playing && !previewing && !interrupt && capabilities.rate && !this.isLive && !this.options.noSkipAhead && rate < FAST_RATE);
  }

  /** Plays at double speed until you call it with false, without changing the speed the viewer chose. Tells whether it is, or was, on. */
  playFast(on: boolean): boolean {
    if (on && !this.canPlayFast) return false;
    if (on === this.state.fast) return on;
    if (on) this.normalRate = this.state.rate;
    const rate = on ? FAST_RATE : this.normalRate;
    this.set({ fast: on, rate });
    this.provider?.setRate(rate);
    return true;
  }

  setQuality(id: number): void {
    this.provider?.setQuality(id);
  }

  setCaption(id: string | null): void {
    const option = this.state.captions.find((item) => item.id === id);
    this.showCaption(option?.id ?? null);
    savePreferences({ captionLang: option?.lang ?? null });
  }

  /** Captions in the chosen language. For captions from the stream, only what has loaded so far. */
  getCues(): Cue[] {
    if (this.state.caption?.startsWith('native-')) {
      const track = this.nativeTrack(this.state.caption);
      return Array.from(track?.cues ?? []).map((cue) => ({
        start: cue.startTime, end: cue.endTime, text: cleanCueText((cue as VTTCue).text),
      }));
    }
    return this.cues;
  }

  /** Closes the screen over the video and continues with `follow`, or else with playing, except at the end. */
  resolveInterrupt(id: string, follow?: string): void {
    if (this.state.interrupt !== id) return;
    this.handled.add(id);
    if (follow) {
      this.handled.delete(follow);
      this.set({ interrupt: follow });
      return;
    }
    this.set({ interrupt: null });
    const next = this.findInterrupt(this.state.ended ? 100 : this.percent);
    if (next) this.set({ interrupt: next.id });
    else if (this.state.ended) this.finish();
    else this.startPlayback();
  }

  /** Shows a screen over the video that was already handled, for example to choose another session. */
  showInterrupt(id: string): void {
    this.handled.delete(id);
    for (const item of this.options.interrupts ?? []) if (item.repeats) this.handled.delete(item.id);
    this.wantsPlay = false;
    this.provider?.pause();
    this.set({ interrupt: id, buffering: false, ended: false });
  }

  /** Lets go of the clock after a live session, so the viewer can watch the recording at their own pace. */
  release(): void {
    this.released = true;
    this.set({ live: false, interrupt: null });
    this.replay();
  }

  emit(type: PlayerEventType, detail?: string): void {
    const event: PlayerEvent = {
      type,
      videoId: this.videoId,
      ...(this.options.title && { title: this.options.title }),
      sessionId: this.sessionId,
      time: this.state.currentTime,
      duration: this.state.duration,
      percent: this.percent,
      watchedPercent: this.tracker.watchedPercent,
      ...(detail !== undefined && { detail }),
      ...(type === 'error' && { fatal: this.state.error !== null }),
    };
    this.options.onEvent?.(event);
    for (const adapter of this.options.analytics ?? []) adapter.onEvent?.(event);
  }

  private allowedRate(rate: number): number {
    if (this.isLive) return 1;
    return this.options.noSkipAhead ? Math.min(1, rate) : rate;
  }

  private get isLive(): boolean {
    return typeof this.options.liveStart === 'number' && !this.released;
  }

  /** Where the video should be now, in seconds. */
  private get livePosition(): number {
    return Math.max(0, (Date.now() - this.options.liveStart!) / 1000);
  }

  /** Moves the video along with the clock. False when the session is over; `grace` lets a video that runs slightly behind finish. */
  private followClock(grace = 0): boolean {
    const { currentTime, duration } = this.state;
    const time = this.livePosition;
    if (duration > 0 && time >= duration + grace) {
      this.wantsPlay = false;
      this.provider?.pause();
      this.set({ interrupt: OVER_INTERRUPT, buffering: false });
      return false;
    }
    if (time < duration && Math.abs(time - currentTime) > LIVE_MARGIN && performance.now() - this.lastAligned > LIVE_PAUSE) {
      this.lastAligned = performance.now();
      this.tracker.break();
      this.set({ currentTime: time });
      this.provider?.seek(time);
    }
    return true;
  }

  private get percent(): number {
    return percentOf(this.state.currentTime, this.state.duration);
  }

  private set(changes: Partial<PlayerState>): void {
    const changed = (Object.keys(changes) as Array<keyof PlayerState>).some((key) => !Object.is(this.state[key], changes[key]));
    if (!changed) return;
    this.state = { ...this.state, ...changes };
    this.notify();
  }

  private notify(): void {
    for (const listener of this.subscribers) listener();
  }

  private makeActive(): void {
    const index = active.indexOf(this);
    if (index < 0) return;
    active.splice(index, 1);
    active.push(this);
  }

  private async createProvider(): Promise<void> {
    const { place } = this;
    if (!place) return;
    const generation = this.generation;
    const isCurrent = () => generation === this.generation;
    const opening = this.platform.open(place);
    this.opening = opening;
    this.set({ loading: true, error: null });
    const saved = this.options.savePosition ? loadPosition(this.videoId) : 0;
    const resume = this.options.noSkipAhead ? Math.min(saved, this.state.reached) : saved;
    const startAt = this.isLive ? this.livePosition : this.state.previewing ? 0 : this.state.currentTime || resume;
    if (this.isLive) this.set({ currentTime: startAt });

    try {
      const token = await this.options.getToken?.();
      if (!isCurrent()) return;
      const provider = await opening.provider({
        source: this.options.source,
        ...(token && { token }),
        startAt,
        muted: this.state.muted,
        volume: this.state.volume,
        playsInline: this.options.playsInline ?? true,
        performance: this.options.performance ?? 'page',
        hideYoutubeUi: this.options.hideYoutubeUi ?? false,
        title: this.options.title ?? this.videoId,
        onChange: (changes) => { if (isCurrent()) this.receive(changes); },
      });
      if (!isCurrent()) {
        provider.destroy();
        return;
      }
      this.provider = provider;
      this.set({ loading: false });
      if (this.state.rate !== 1) provider.setRate(this.state.rate);
      // A click while loading may have changed the position or the sound.
      if (this.state.currentTime > 0 && Math.abs(this.state.currentTime - startAt) > 1) provider.seek(this.state.currentTime);
      provider.setMuted(this.state.muted);
      if (this.state.caption?.startsWith('native-')) provider.setNativeCaption(this.state.caption);
      if (this.wantsPlay) this.providerPlay();
    } catch (error) {
      if (!isCurrent()) return;
      const wanted = this.wantsPlay;
      this.wantsPlay = false;
      const lostConnection = !this.platform.isOnline() || (error instanceof Error && error.message === CONNECTION_LOST);
      const message = error instanceof Error ? error.message : 'The video could not be loaded.';
      this.set({ loading: false, buffering: false, error: lostConnection ? CONNECTION_LOST : message, lostConnection });
      this.reportError(wanted);
    }
  }

  /** Stops with a message, for example when someone tampered with the player. */
  fail(message: string): void {
    this.provider?.pause();
    this.receive({ error: message, playing: false });
  }

  /** Reloads the source after an error, at the same position and with a new token. */
  retry(): void {
    this.reload();
    this.startPlayback();
  }

  private reload(): void {
    clearTimeout(this.reconnectTimer);
    this.generation += 1;
    this.provider?.destroy();
    this.provider = null;
    this.opening?.remove();
    this.loadingPromise = null;
    this.set({ error: null, lostConnection: false, reconnecting: false, ready: false });
  }

  /** A lost connection counts as one error, however many attempts it takes to come back. */
  private reportError(wanted: boolean): void {
    if (this.attempts === 0) this.emit('error', this.state.error ?? undefined);
    if (!this.state.lostConnection) return;
    if (this.attempts === 0) this.playAfterReconnect = wanted;
    const delay = RECONNECT_DELAYS[this.attempts];
    this.set({ reconnecting: !this.platform.isOnline() || delay !== undefined });
    // Without internet the event "online" starts the next attempt.
    if (!this.platform.isOnline() || delay === undefined) return;
    this.attempts += 1;
    this.reconnectTimer = setTimeout(() => this.reconnect(), delay);
  }

  private reconnect(): void {
    this.reload();
    if (this.playAfterReconnect && !this.state.interrupt) this.startPlayback();
    else void this.load();
  }

  private startPlayback(): void {
    if (this.isLive) {
      this.lastAligned = -LIVE_PAUSE;
      if (!this.followClock()) return;
    }
    this.wantsPlay = true;
    this.set({ buffering: true });
    if (this.provider) this.providerPlay();
    else void this.load();
  }

  private providerPlay(): void {
    const provider = this.provider;
    if (!provider) return;
    clearTimeout(this.startTimer);
    if (!provider.video && !provider.native) {
      this.startTimer = setTimeout(() => {
        if (this.wantsPlay && !this.state.playing) this.set({ needsDirectTap: true, buffering: false });
      }, START_TIMEOUT);
    }
    Promise.resolve(provider.play()).catch((error: unknown) => {
      if (this.provider !== provider || (error instanceof Error && error.name === 'AbortError')) return;
      // NotAllowedError: the browser does not allow autoplay with sound. The start button then stays.
      this.wantsPlay = false;
      this.set({ buffering: false, previewing: false, started: this.state.currentTime > 0 });
    });
  }

  private leavePreview(): void {
    this.set({ previewing: false, started: true });
    const saved = this.options.savePosition ? loadPosition(this.videoId) : 0;
    this.setMuted(false);
    this.seek(saved);
    if (!this.state.interrupt) this.startPlayback();
  }

  private receive(changes: Partial<MediaState>): void {
    const before = this.state;
    if (before.previewing) {
      this.receivePreview(changes);
      return;
    }
    this.set(changes);
    const { state } = this;

    if (!before.ready && state.ready) this.emit('ready');
    if (changes.nativeCaptions) this.receiveNativeCaptions(changes.nativeCaptions);
    // Someone who comes after the end has nothing to watch along with.
    if (this.isLive && before.duration === 0 && state.duration > 0 && this.livePosition >= state.duration && state.interrupt === null) {
      this.followClock();
      return;
    }
    if (changes.error) {
      const wanted = this.wantsPlay || before.playing;
      this.wantsPlay = false;
      this.set({ buffering: false });
      this.reportError(wanted);
    }
    if (!before.playing && state.playing) this.handlePlay();
    if (before.playing && !state.playing) this.handlePause();
    if (this.skippedAhead(before.playing || state.playing)) return;
    if (changes.currentTime !== undefined) this.handleTime();
    if (!before.ended && state.ended) this.handleEnded();
  }

  private receivePreview(changes: Partial<MediaState>): void {
    this.set(changes);
    if (changes.nativeCaptions) this.receiveNativeCaptions(changes.nativeCaptions);
    if (changes.error) this.reportError(true);
    if (changes.currentTime !== undefined) this.updateCue();
    const { previewSeconds } = this.options;
    if (changes.ended || (previewSeconds && this.state.currentTime >= previewSeconds)) {
      this.set({ ended: false, currentTime: 0 });
      this.provider?.seek(0);
      this.startPlayback();
    }
  }

  private handlePlay(): void {
    this.lastTick = performance.now();
    clearTimeout(this.startTimer);
    this.set({ needsDirectTap: false, started: true, error: null });
    if (this.state.interrupt) {
      this.provider?.pause();
      return;
    }
    this.wantsPlay = true;
    this.reportTimer ??= setInterval(() => this.report(false), this.platform.closesSilently?.() ? REPORT_INTERVAL_IN_APP : REPORT_INTERVAL);
    this.emit('play');
  }

  private handlePause(): void {
    this.playFast(false);
    this.tracker.break();
    this.storePosition();
    if (this.state.ended) return;
    this.wantsPlay = false;
    this.emit('pause');
  }

  /**
   * Puts someone back who got ahead without watching, for example with the buttons of the video service.
   * Measured against the clock, because browsers report the position only now and then in a background tab.
   */
  private skippedAhead(playing: boolean): boolean {
    const { currentTime, duration, ended, reached, started } = this.state;
    const time = ended && duration > 0 ? duration : currentTime;
    if (this.options.noSkipAhead && !this.isLive) {
      const watched = playing ? (performance.now() - this.lastTick) / 1000 : 0;
      if (time > reached + watched + SKIP_MARGIN) {
        this.tracker.break();
        this.provider?.seek(reached);
        this.set({ currentTime: reached, ended: false });
        if (ended) this.startPlayback();
        return true;
      }
      if (playing) this.lastTick = performance.now();
    }
    if (started && time > reached) this.set({ reached: time });
    return false;
  }

  private handleTime(): void {
    const { currentTime, duration, playing, rate } = this.state;
    if (playing) {
      this.tracker.tick(currentTime, duration, rate);
      this.attempts = 0;
    }
    if (playing && this.isLive) this.followClock(LIVE_MARGIN);
    this.updateCue();
    if (Math.abs(currentTime - this.lastSaved) > 3) this.storePosition();
    this.updateMilestone(this.percent);
    this.updateWatched();
    // Without 100: that one belongs to the real end.
    if (playing) this.checkInterrupts(Math.min(this.percent, 99.99));
  }

  private updateMilestone(percent: number): void {
    const reached = Math.floor(percent / 10) * 10;
    if (reached <= this.milestone || !this.state.started) return;
    this.milestone = reached;
    this.emit('milestone', String(reached));
  }

  private updateWatched(): void {
    const watched = this.tracker.watchedPercent;
    while (watched >= (WATCHED_STEPS[this.watchedStep] ?? Infinity)) {
      this.emit('watched', String(WATCHED_STEPS[this.watchedStep]));
      this.watchedStep += 1;
    }
  }

  private handleEnded(): void {
    if (this.state.interrupt === OVER_INTERRUPT) return;
    this.wantsPlay = false;
    if (this.options.savePosition) savePosition(this.videoId, null);
    if (this.options.noSkipAhead) saveReached(this.videoId, this.state.reached);
    this.updateMilestone(100);
    this.emit('ended');
    this.report(false);
    const next = this.findInterrupt(100);
    if (next) this.set({ interrupt: next.id });
    else this.finish();
  }

  /** The video and all screens after it are done. */
  private finish(): void {
    this.emit('complete');
    if (this.isLive) {
      this.set({ interrupt: OVER_INTERRUPT });
      return;
    }
    if (this.options.onEnd === 'loop') this.replay();
    if (this.options.onEnd === 'restart') {
      this.provider?.seek(0);
      this.provider?.pause();
      this.set({ ended: false, currentTime: 0, started: false });
    }
  }

  private findInterrupt(percent: number): Interrupt | undefined {
    return (this.options.interrupts ?? [])
      .filter((item) => item.at <= percent && !this.handled.has(item.id))
      .sort((a, b) => a.at - b.at)[0];
  }

  private checkInterrupts(percent: number): void {
    if (this.state.interrupt) return;
    const next = this.findInterrupt(percent);
    if (!next) return;
    this.wantsPlay = false;
    this.provider?.pause();
    if (this.provider) this.platform.leavePip?.(this.provider);
    this.set({ interrupt: next.id, buffering: false });
  }

  private storePosition(): void {
    if (this.options.noSkipAhead && this.state.started) saveReached(this.videoId, this.state.reached);
    if (!this.options.savePosition || !this.state.started) return;
    this.lastSaved = this.state.currentTime;
    const finished = this.percent >= FINISHED_PERCENT;
    if (this.state.currentTime > 0) savePosition(this.videoId, finished ? null : this.state.currentTime);
  }

  private leave(): void {
    this.storePosition();
    this.report(true);
  }

  private report(leaving: boolean): void {
    if (this.tracker.secondsWatched <= 0) return;
    const report: ViewReport = {
      sessionId: this.sessionId,
      videoId: this.videoId,
      ...(this.options.title && { title: this.options.title }),
      duration: this.state.duration,
      secondsWatched: Math.round(this.tracker.secondsWatched),
      percentReached: Math.round(this.tracker.percentReached),
      buckets: this.tracker.serialize(),
      platform: this.platform.name(),
      ...((this.identity ?? this.options.viewer) && { viewer: this.identity ?? this.options.viewer }),
    };
    for (const adapter of this.options.analytics ?? []) adapter.onReport?.(report, leaving);
  }

  private externalCaptions(): CaptionOption[] {
    return (this.options.captions ?? []).map((track, index) => ({ id: `file-${index}`, label: track.label, lang: track.lang }));
  }

  private receiveNativeCaptions(native: CaptionOption[]): void {
    this.set({ captions: [...this.externalCaptions(), ...native] });
    if (this.state.caption === null) this.applyDefaultCaption();
  }

  private applyDefaultCaption(): void {
    const { captionLang } = loadPreferences();
    const { captions } = this.state;
    const wanted = this.options.captionsOnByDefault || (this.options.mutedPreview && this.options.previewCaptions);
    const preferred = captionLang ? captions.find((item) => item.lang === captionLang) : undefined;
    const choice = preferred ?? (wanted && captionLang !== null ? captions[0] : undefined);
    if (choice) this.showCaption(choice.id);
  }

  private nativeTrack(id: string): TextTrack | undefined {
    const tracks = Array.from(this.video?.textTracks ?? []).filter((track) => ['subtitles', 'captions'].includes(track.kind));
    return tracks[Number(id.replace('native-', ''))];
  }

  private showCaption(id: string | null): void {
    this.captionLoad?.abort();
    this.stopCueListener?.();
    this.stopCueListener = null;
    this.cues = [];
    this.set({ caption: id, cueText: '' });
    const native = id?.startsWith('native-') ? id : null;
    this.provider?.setNativeCaption(native);
    if (id === null) return;
    if (native) this.listenToNativeCues(native);
    else void this.loadCaptionFile(id);
  }

  private listenToNativeCues(id: string): void {
    const track = this.nativeTrack(id);
    if (!track) return;
    const update = () => this.set({ cueText: Array.from(track.activeCues ?? []).map((cue) => cleanCueText((cue as VTTCue).text)).join('\n') });
    track.addEventListener('cuechange', update);
    this.stopCueListener = () => track.removeEventListener('cuechange', update);
  }

  private async loadCaptionFile(id: string): Promise<void> {
    const track = this.options.captions?.[Number(id.replace('file-', ''))];
    if (!track) return;
    const request = new AbortController();
    this.captionLoad = request;
    try {
      const response = await fetch(track.src, { signal: request.signal });
      if (!response.ok) throw new Error(`Captions not found (${response.status})`);
      const cues = parseCaptions(await response.text());
      if (request.signal.aborted) return;
      this.cues = cues;
      this.updateCue();
      this.notify();
    } catch (error) {
      if (request.signal.aborted) return;
      this.set({ caption: null });
      this.emit('error', error instanceof Error ? error.message : 'Captions could not be loaded.');
    }
  }

  private updateCue(): void {
    if (this.cues.length > 0) this.set({ cueText: cueAt(this.cues, this.state.currentTime) });
  }
}
