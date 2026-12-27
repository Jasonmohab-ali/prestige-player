import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { OVER_INTERRUPT, PlayerController, type Interrupt } from '../core/controller';
import { defaultTexts, mergePresets, resolvePreset } from '../core/presets';
import { hasOwnStart, ownTimeZone, sessionStart } from '../core/schedule';
import { cloudflareBase, defaultPoster, fetchPoster, parseSource, sourceKey } from '../core/source';
import { hasGivenEmail, loadRegistration, loadTimeZone, saveTimeZone } from '../core/storage';
import { styleVariables } from '../core/style';
import type { AnalyticsAdapter, Language, MediaItem, OverlayPosition, Performance, PlayerEvent, PresetConfig, Registration, VideoSource, Viewer } from '../core/types';
import { PlayerContext, usePlayer, useLabels, usePlayerState, usePrestigeSettings, type PrestigeSettings } from './context';
import { BroadcastScreen, QuestionForm, useBroadcast, type GetBroadcast, type OnQuestion } from './Broadcast';
import { useCards } from './Cards';
import { Controls } from './Controls';
import { CloseIcon, PlayIcon } from './icons';
import { fill } from './labels';
import { Loader } from './Loader';
import { ActionBar, CallToAction, Captions, CTA_INTERRUPT, EMAIL_INTERRUPT, EmailCapture, safeHref, type OnEmail, TimedOverlayView, Watermark } from './Overlays';
import { resolveChapters } from './Progress';
import { Reactions } from './Reactions';
import { useFocusMode, useFullscreen, useIdle, useSticky } from './use-player-behavior';
import { LiveNote, REGISTER_INTERRUPT, RegistrationForm, SessionOver, WAIT_INTERRUPT, WaitingRoom } from './Webinar';

export interface PrestigePlayerProps extends Partial<MediaItem> {
  /** Id from the PrestigeProvider media library. Individual props take priority over the library. */
  mediaId?: string;
  /** Name in analytics and saved position. */
  videoId?: string;
  playsInline?: boolean;
  /** playback: load right away. page: load on interaction. extreme: no poster in advance either. */
  performance?: Performance;
  viewer?: Viewer;
  /** Fetches an access token for a private Cloudflare video. */
  getToken?: () => Promise<string>;
  /** false loads nothing from the video service until the viewer agrees. */
  consent?: boolean;
  onConsent?: () => void;
  analytics?: AnalyticsAdapter[];
  onEvent?: (event: PlayerEvent) => void;
  /** Receives what a viewer fills in, both in the email form and when registering for a webinar. */
  onEmail?: OnEmail;
  /** Receives each question a viewer sends during a broadcast. */
  onQuestion?: OnQuestion;
  /** Tells whether the broadcast is on air, instead of `broadcast.statusUrl`. */
  getBroadcast?: GetBroadcast;
  /** Gives access to the player, for example to seek yourself. */
  onController?: (controller: PlayerController | null) => void;
  className?: string;
}

const SERVICE: Partial<Record<VideoSource['type'], string>> = { cloudflare: 'Cloudflare', youtube: 'YouTube', vimeo: 'Vimeo', loom: 'Loom' };

interface Resolved {
  props: PrestigePlayerProps;
  /** Null only for a broadcast, which gets its stream from the status. */
  source: VideoSource | null;
  config: PresetConfig;
}

/** What a broadcast adds to the player while it is on air. */
interface OnAir {
  onBroadcast: (what: 'ended' | 'error') => void;
  below: ReactNode;
}

function resolveProps(props: PrestigePlayerProps, settings: PrestigeSettings): Resolved | string {
  const media = props.mediaId ? settings.media[props.mediaId] : undefined;
  if (props.mediaId && !media && !props.src) return `Video "${props.mediaId}" is not in the media library.`;
  const given = Object.fromEntries(Object.entries(props).filter(([, value]) => value !== undefined));
  const merged: PrestigePlayerProps = { ...media, ...given };
  try {
    const preset = resolvePreset(merged.preset ?? 'default', settings.presets);
    const config = mergePresets(defaultTexts(merged.language), settings.defaults, preset, merged.options);
    const hasStatus = config.broadcast.enabled && Boolean(config.broadcast.statusUrl ?? merged.getBroadcast);
    if (!merged.src && !hasStatus) return 'Provide a src or mediaId.';
    return { props: merged, source: merged.src ? parseSource(merged.src) : null, config };
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

export function PrestigePlayer(props: PrestigePlayerProps) {
  const settings = usePrestigeSettings();
  const [accepted, setAccepted] = useState(false);
  const resolved = resolveProps(props, settings);
  if (typeof resolved === 'string') return <div className="pp pp-failed" role="alert">{resolved}</div>;
  if (resolved.props.consent === false && !accepted) {
    return <Consent source={resolved.source ?? { type: 'hls', id: '' }} language={resolved.props.language} aspectRatio={resolved.props.aspectRatio} onAccept={() => { setAccepted(true); resolved.props.onConsent?.(); }} />;
  }
  if (resolved.config.broadcast.enabled) return <Broadcast {...resolved} />;
  if (!resolved.source) return null;
  return <Player key={`${sourceKey(resolved.source)}|${resolved.props.videoId ?? resolved.props.mediaId ?? ''}`} {...resolved} source={resolved.source} />;
}

/** A real live broadcast: waits for it, plays it, picks it up again after a drop and closes when it is over. */
function Broadcast({ props, source, config: given }: Resolved) {
  const settings = usePrestigeSettings();
  const labels = useLabels(props.language);
  // The registration screens of a webinar belong to a recording; a broadcast has its own waiting screen.
  const config = useMemo((): PresetConfig => ({
    ...given,
    webinar: { ...given.webinar, enabled: false, live: false },
    behavior: { ...given.behavior, savePosition: false, noSkipAhead: false, onEnd: 'stop' },
  }), [given]);
  const { phase, src, start, attempt, onBroadcast } = useBroadcast(config.broadcast, props.src, props.getBroadcast);
  const [draft, setDraft] = useState('');
  const controller = useRef<PlayerController | null>(null);
  const { onController } = props;
  const keepController = useMemo(() => (next: PlayerController | null) => { controller.current = next; onController?.(next); }, [onController]);
  let live: VideoSource | null = null;
  try {
    live = phase === 'live' && src ? parseSource(src) : null;
  } catch (error) {
    console.error('Prestige Player:', error);
  }
  const videoId = props.videoId ?? props.mediaId ?? (source ? sourceKey(source) : 'broadcast');
  const viewer = props.viewer ?? settings.viewer;
  const below = config.broadcast.questions && phase !== 'over' && (
    <QuestionForm settings={config.broadcast} labels={labels} viewer={viewer} videoId={videoId} start={start} draft={draft} onDraft={setDraft}
      onQuestion={props.onQuestion} onSent={() => controller.current?.emit('question')} />
  );
  if (!live) {
    return (
      <BroadcastScreen phase={phase === 'live' ? 'waiting' : phase} start={start} labels={labels} config={config} title={props.title ?? ''}
        className={props.className} aspectRatio={ratioStyle(props.aspectRatio)} below={below} />
    );
  }
  return (
    <Player key={`${sourceKey(live)}|${attempt}`} props={{ ...props, videoId, autoplay: true, mutedPreview: false, onController: keepController }}
      source={live} config={config} onAir={{ onBroadcast, below }} />
  );
}

function ratioStyle(aspectRatio: string | undefined): string | undefined {
  const match = aspectRatio?.match(/^\s*(\d+(?:\.\d+)?)\s*[:/]\s*(\d+(?:\.\d+)?)\s*$/);
  return match ? `${match[1]} / ${match[2]}` : undefined;
}

function Consent({ source, language, aspectRatio, onAccept }: { source: VideoSource; language: Language | undefined; aspectRatio: string | undefined; onAccept: () => void }) {
  const labels = useLabels(language);
  const service = SERVICE[source.type] ?? (source.type === 'protected' ? labels.ownServer : labels.anotherServer);
  return (
    <div className="pp" data-skin="modern">
      <div className="pp-stage" style={{ aspectRatio: ratioStyle(aspectRatio) }}>
        <div className="pp-modal">
          <p className="pp-headline">{fill(labels.consentTitle, { service })}</p>
          <p className="pp-small">{fill(labels.consentText, { service })}</p>
          <button type="button" className="pp-cta" onClick={onAccept}>{labels.consentButton}</button>
        </div>
      </div>
    </div>
  );
}

function buildInterrupts(config: PresetConfig, viewer: Viewer | undefined, start: number | null): Interrupt[] {
  const { emailCapture, callToAction, webinar } = config;
  return [
    // The address of a signed-in or registered viewer is already known, but not always the session.
    ...(webinar.enabled && (!viewer?.email || (hasOwnStart(webinar) && start === null)) ? [{ id: REGISTER_INTERRUPT, at: 0, repeats: false, immediate: true }] : []),
    ...(webinar.enabled && start !== null && start > Date.now() ? [{ id: WAIT_INTERRUPT, at: 0, repeats: false, immediate: true }] : []),
    ...(emailCapture.enabled && !viewer?.email && !hasGivenEmail() ? [{ id: EMAIL_INTERRUPT, at: emailCapture.at, repeats: false }] : []),
    ...(callToAction.enabled ? [{ id: CTA_INTERRUPT, at: callToAction.at, repeats: true }] : []),
  ];
}

function Player({ props, source, config, onAir }: Resolved & { source: VideoSource; onAir?: OnAir }) {
  const settings = usePrestigeSettings();
  const videoId = props.videoId ?? props.mediaId;
  const [registration, setRegistration] = useState(() => (config.webinar.enabled ? loadRegistration(videoId ?? sourceKey(source)) : null));
  const start = config.webinar.enabled ? sessionStart(config.webinar, registration) : null;
  const viewer: Viewer | undefined = props.viewer ?? settings.viewer ?? registration ?? undefined;
  const analytics = props.analytics ?? settings.analytics;
  const labels = useLabels(props.language);
  const identity = viewer?.email ?? viewer?.id ?? viewer?.name;
  const media = useRef<HTMLDivElement>(null);
  const { onController } = props;

  const controllerOptions = {
    ...(props.title && { title: props.title }),
    captions: props.captions ?? [],
    autoplay: props.autoplay ?? false,
    mutedPreview: props.mutedPreview ?? false,
    previewSeconds: props.previewSeconds ?? 0,
    previewCaptions: props.previewCaptions ?? false,
    playsInline: props.playsInline ?? true,
    performance: props.performance ?? 'page',
    savePosition: config.behavior.savePosition,
    captionsOnByDefault: config.behavior.captionsOnByDefault,
    noSkipAhead: config.behavior.noSkipAhead,
    liveStart: config.webinar.live ? start : null,
    broadcast: onAir !== undefined,
    ...(onAir && { onBroadcast: onAir.onBroadcast }),
    hideYoutubeUi: config.behavior.hideYoutubeUi,
    onEnd: config.behavior.onEnd,
    analytics,
    ...(identity && { viewer: identity }),
    ...(props.getToken && { getToken: props.getToken }),
    ...(props.onEvent && { onEvent: props.onEvent }),
  };
  const [controller] = useState(() => new PlayerController({ source, ...(videoId && { videoId }), ...controllerOptions }));

  // Update first, then connect: the order of these effects matters.
  useEffect(() => controller.update({ ...controllerOptions, interrupts: buildInterrupts(config, viewer, start) }));
  useEffect(() => {
    controller.attach(media.current!);
    return () => controller.detach();
  }, [controller]);
  useEffect(() => {
    onController?.(controller);
    return () => onController?.(null);
  }, [controller, onController]);

  const [timeZone, setZone] = useState(() => loadTimeZone() ?? ownTimeZone());
  const [tookOffer, setTookOffer] = useState(false);
  const context = {
    controller, config, labels, timeZone, tookOffer, onTakeOffer: () => setTookOffer(true),
    setTimeZone: (next: string) => { saveTimeZone(next); setZone(next); },
  };
  return (
    <PlayerContext.Provider value={context}>
      <Shell props={props} source={source} viewer={viewer} start={start} mediaRef={media} onEmail={props.onEmail ?? settings.onEmail} onRegistered={setRegistration} onAir={onAir !== undefined} below={onAir?.below} />
    </PlayerContext.Provider>
  );
}

function usePoster(source: VideoSource, props: PrestigePlayerProps): string | null {
  const direct = props.poster ?? (props.getToken ? null : defaultPoster(source));
  const [fetched, setFetched] = useState<string | null>(null);
  const skip = direct !== null || props.performance === 'extreme';
  useEffect(() => {
    if (skip) return;
    const request = new AbortController();
    fetchPoster(source, request.signal).then(
      (url) => { if (!request.signal.aborted) setFetched(url); },
      () => { /* Without a poster image the background stays plain; the video itself works fine. */ },
    );
    return () => request.abort();
    // The player is created again when the source changes.
  }, [skip]);
  return props.performance === 'extreme' ? null : (direct ?? fetched);
}

function Poster({ url }: { url: string }) {
  const [source, setSource] = useState(url);
  const fallback = () => setSource((current) => current.replace('maxresdefault', 'hqdefault'));
  return (
    <img className="pp-poster" src={source} alt="" onError={fallback}
      // YouTube sends a gray 120-pixel image when the large version does not exist.
      onLoad={(event) => { if (event.currentTarget.naturalWidth === 120) fallback(); }} />
  );
}

interface ShellProps {
  props: PrestigePlayerProps;
  source: VideoSource;
  viewer: Viewer | undefined;
  /** Start of the webinar for this viewer. */
  start: number | null;
  mediaRef: RefObject<HTMLDivElement | null>;
  onEmail: OnEmail | undefined;
  onRegistered: (registration: Registration) => void;
  /** A real broadcast is playing. */
  onAir: boolean;
  /** Stands below the video, with the cards. */
  below: ReactNode;
}

function Shell({ props, source, viewer, start, mediaRef, onEmail, onRegistered, onAir, below }: ShellProps) {
  const { controller, config, labels } = usePlayer();
  const { behavior, style } = config;
  const slot = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const playing = usePlayerState((state) => state.playing);
  const started = usePlayerState((state) => state.started);
  const previewing = usePlayerState((state) => state.previewing);
  const buffering = usePlayerState((state) => state.buffering);
  const interrupt = usePlayerState((state) => state.interrupt);
  const error = usePlayerState((state) => state.error);
  const needsDirectTap = usePlayerState((state) => state.needsDirectTap);
  const hasProgress = usePlayerState((state) => state.currentTime > 0);
  const mark = usePlayerState((state) => state.mark);
  const live = usePlayerState((state) => state.live);
  const poster = usePoster(source, props);
  const audio = source.type === 'audio' || props.audio === true;
  const { sticky, dismiss } = useSticky(controller, slot, behavior.stickyOnScroll);
  const { mode, toggle: toggleFullscreen } = useFullscreen(controller, root);
  const cards = useCards(viewer, mode !== 'off');
  const { idle, wake, sleep } = useIdle(behavior.autoHide && playing && !audio);
  useFocusMode(controller, slot, behavior.focusMode, behavior.stickyOnScroll);

  const chapters = useMemo(() => resolveChapters(props.chapters), [props.chapters]);
  const title = props.title ?? '';
  const isFrame = ['youtube', 'vimeo', 'loom'].includes(source.type);
  const showStart = !playing && !interrupt && !error && !needsDirectTap && !buffering && config.controls.largePlay && !audio;
  // YouTube and Loom show their own buttons while the video is paused; the image in front keeps them hidden.
  const showPoster = poster && !needsDirectTap && !previewing && (!started || !hasProgress);
  const thumbnail = source.type === 'cloudflare' && !props.getToken
    ? (time: number) => `${cloudflareBase(source)}/thumbnails/thumbnail.jpg?time=${time}s&height=144`
    : undefined;

  // The start button and screens over the video disappear after use. Without focus on the player the keyboard shortcuts would stop working.
  const focusPlayer = () => root.current?.focus({ preventScroll: true });
  useEffect(() => (interrupt ? focusPlayer : undefined), [interrupt]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || interrupt) return;
    const target = event.target as HTMLElement;
    if (target.closest('input, textarea, select, .pp-panel')) return;
    if ([' ', 'Enter'].includes(event.key) && target.closest('button, a')) return;
    const { volume, rate, captions, caption, capabilities } = controller.getState();
    const actions: Record<string, () => void> = {
      ' ': () => controller.toggle(),
      k: () => controller.toggle(),
      ArrowLeft: () => controller.skip(-5),
      ArrowRight: () => controller.skip(5),
      j: () => controller.skip(-10),
      l: () => controller.skip(10),
      ArrowUp: () => controller.setVolume(volume + 0.1),
      ArrowDown: () => controller.setVolume(volume - 0.1),
      m: () => controller.setMuted(!controller.getState().muted),
      f: () => { if (!audio) toggleFullscreen(); },
      c: () => controller.setCaption(caption ? null : (captions[0]?.id ?? null)),
      '>': () => { if (capabilities.rate) controller.setRate(Math.min(2, rate + 0.25)); },
      '<': () => { if (capabilities.rate) controller.setRate(Math.max(0.5, rate - 0.25)); },
    };
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    wake();
    action();
  };

  const controls = (
    <Controls chapters={chapters} audio={audio} fullscreen={mode !== 'off'} onFullscreen={toggleFullscreen}
      hidden={(!started && !audio) || previewing || interrupt !== null || needsDirectTap || idle} {...(thumbnail && { thumbnail })} />
  );
  const stacked = config.skin === 'stacked' || audio;
  const corner = style.logo && !style.hideLogo && style.logoPosition === 'top-left' ? 'right' : 'left';

  return (
    <div className={['pp-slot', props.className].filter(Boolean).join(' ')} ref={slot}>
      <div ref={root} className="pp" data-skin={config.skin} data-audio={audio || undefined} data-sticky={sticky || undefined}
        data-fullscreen={mode !== 'off' || undefined} data-page={mode === 'page' || undefined} data-idle={idle || undefined}
        role="region" aria-label={title || controller.videoId} tabIndex={-1}
        style={styleVariables(style) as CSSProperties}
        onKeyDown={onKeyDown} onContextMenu={(event) => { if (!(event.target as HTMLElement).closest('input, a')) event.preventDefault(); }}
        onDragStart={(event) => event.preventDefault()} onPointerMove={wake} onFocus={wake} onPointerLeave={sleep}
        onPointerEnter={() => { if (props.performance !== 'extreme' && interrupt !== REGISTER_INTERRUPT && interrupt !== WAIT_INTERRUPT) void controller.load(); }}>
        <div className="pp-stage" style={{ aspectRatio: audio ? undefined : ratioStyle(props.aspectRatio) }}>
          <div className="pp-video" ref={mediaRef} data-frame={isFrame || undefined} />
          {audio && poster && <img className="pp-cover" src={poster} alt="" />}
          {audio && <p className="pp-audio-title">{title}</p>}
          {!audio && showPoster && <Poster url={poster} />}
          {!audio && showPoster && style.posterDim > 0 && <div className="pp-dim" />}
          {!audio && showPoster && style.showTitle && title && <p className="pp-title">{title}</p>}
          {!needsDirectTap && !audio && (
            <div className="pp-surface" onClick={() => controller.toggle()} onDoubleClick={() => { if (config.controls.fullscreen) toggleFullscreen(); }} />
          )}
          {previewing && props.previewImage && <img className="pp-preview" src={props.previewImage} alt="" />}
          {previewing && playing && !props.previewImage && <span className="pp-sound">{labels.tapForSound}</span>}
          {!audio && (config.watermark.enabled || mark) && started && <Watermark viewer={viewer} mark={mark} />}
          {(props.overlays ?? []).map((overlay) => <TimedOverlayView key={overlay.id} overlay={overlay} />)}
          {style.logo && !style.hideLogo && <Logo url={style.logo} link={style.logoLink} position={style.logoPosition} />}
          {live && start !== null && !interrupt && <LiveNote start={start} corner={corner} />}
          {onAir && started && !interrupt && <p className="pp-live pp-onair" data-corner={corner}><b>{labels.liveNow}</b></p>}
          <Captions />
          {showStart && (
            <button type="button" className="pp-start" data-shape={style.playShape} data-pulse={style.playPulse || undefined} onClick={() => { focusPlayer(); void controller.play(); }} aria-label={live ? labels.joinNow : title ? fill(labels.playVideo, { title }) : labels.play}>
              <PlayIcon />
            </button>
          )}
          {buffering && !interrupt && !(onAir && error) && <Loader style={style} label={labels.loading} />}
          {/* A broadcast that drops is picked up again by itself, so the viewer gets no error to act on. */}
          {onAir && error && <Loader style={style} label={labels.reconnecting} />}
          {!stacked && controls}
          {interrupt === EMAIL_INTERRUPT && <EmailCapture onEmail={onEmail} />}
          {interrupt === REGISTER_INTERRUPT && <RegistrationForm viewer={viewer} onEmail={onEmail} onRegistered={onRegistered} />}
          {interrupt === WAIT_INTERRUPT && <WaitingRoom start={start ?? 0} title={title} />}
          {interrupt === OVER_INTERRUPT && <SessionOver title={title} />}
          {interrupt === CTA_INTERRUPT && <CallToAction />}
          {error && !onAir && (
            <div className="pp-modal" role="alert">
              <p className="pp-headline">{labels.errors[error] ?? error}</p>
              <button type="button" className="pp-cta" onClick={() => controller.retry()}>{labels.retry}</button>
            </div>
          )}
          {cards && !interrupt && mode !== 'off' && <div className="pp-floating">{cards}</div>}
          {sticky && <button type="button" className="pp-button pp-dismiss" aria-label={labels.close} onClick={dismiss}><CloseIcon /></button>}
        </div>
        {stacked && controls}
        {mode === 'off' && !sticky && cards}
        {mode === 'off' && !sticky && config.reactions.enabled && !onAir && <Reactions />}
        {mode === 'off' && !sticky && below}
        {config.actionBar.enabled && mode === 'off' && !sticky && <ActionBar />}
      </div>
    </div>
  );
}

function Logo({ url, link, position }: { url: string; link: string | undefined; position: OverlayPosition }) {
  const href = safeHref(link);
  const image = <img src={url} alt="" />;
  return <div className="pp-logo" data-position={position}>{href ? <a href={href} target="_blank" rel="noopener" aria-label={href}>{image}</a> : image}</div>;
}
