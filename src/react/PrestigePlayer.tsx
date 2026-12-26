import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type RefObject } from 'react';
import { PlayerController, type Interrupt } from '../core/controller';
import { mergePresets, resolvePreset } from '../core/presets';
import { cloudflareBase, defaultPoster, fetchPoster, parseSource, sourceKey } from '../core/source';
import { hasGivenEmail } from '../core/storage';
import { styleVariables } from '../core/style';
import type { AnalyticsAdapter, MediaItem, OverlayPosition, Performance, PlayerEvent, PresetConfig, VideoSource, Viewer } from '../core/types';
import { PlayerContext, usePlayer, usePlayerState, usePrestigeSettings, type PrestigeSettings } from './context';
import { Controls } from './Controls';
import { CloseIcon, PlayIcon } from './icons';
import { fill, type Labels } from './labels';
import { Loader } from './Loader';
import { ActionBar, CallToAction, Captions, CTA_INTERRUPT, EMAIL_INTERRUPT, EmailCapture, safeHref, TimedOverlayView, Watermark } from './Overlays';
import { resolveChapters } from './Progress';
import { useFocusMode, useFullscreen, useIdle, useSticky } from './use-player-behavior';

export interface PrestigePlayerProps extends Partial<MediaItem> {
  /** Id uit de mediabibliotheek van PrestigeProvider. Losse props gaan voor op de bibliotheek. */
  mediaId?: string;
  /** Naam in statistieken en opgeslagen positie. */
  videoId?: string;
  playsInline?: boolean;
  /** playback: direct laden. page: pas laden bij interactie. extreme: ook geen beeld vooraf. */
  performance?: Performance;
  viewer?: Viewer;
  /** Haalt een toegangstoken op voor een afgeschermde Cloudflare-video. */
  getToken?: () => Promise<string>;
  /** false laadt niets van de videodienst totdat de kijker akkoord geeft. */
  consent?: boolean;
  onConsent?: () => void;
  analytics?: AnalyticsAdapter[];
  onEvent?: (event: PlayerEvent) => void;
  onEmail?: (email: string, videoId: string) => Promise<void> | void;
  /** Geeft toegang tot de speler, bijvoorbeeld om zelf te spoelen. */
  onController?: (controller: PlayerController | null) => void;
  className?: string;
}

const SERVICE: Record<VideoSource['type'], string> = {
  cloudflare: 'Cloudflare', youtube: 'YouTube', vimeo: 'Vimeo', loom: 'Loom', hls: 'een andere server', file: 'een andere server', audio: 'een andere server', protected: 'de videoserver van deze website',
};

interface Resolved {
  props: PrestigePlayerProps;
  source: VideoSource;
  config: PresetConfig;
}

function resolveProps(props: PrestigePlayerProps, settings: PrestigeSettings): Resolved | string {
  const media = props.mediaId ? settings.media[props.mediaId] : undefined;
  if (props.mediaId && !media && !props.src) return `Video "${props.mediaId}" staat niet in de mediabibliotheek.`;
  const given = Object.fromEntries(Object.entries(props).filter(([, value]) => value !== undefined));
  const merged: PrestigePlayerProps = { ...media, ...given };
  if (!merged.src) return 'Geef een src of mediaId op.';
  try {
    const preset = resolvePreset(merged.preset ?? 'default', settings.presets);
    return { props: merged, source: parseSource(merged.src), config: mergePresets(settings.defaults, preset, merged.options) };
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

export function PrestigePlayer(props: PrestigePlayerProps) {
  const settings = usePrestigeSettings();
  const { labels } = settings;
  const [accepted, setAccepted] = useState(false);
  const resolved = resolveProps(props, settings);
  if (typeof resolved === 'string') return <div className="pp pp-failed" role="alert">{resolved}</div>;
  if (resolved.props.consent === false && !accepted) {
    return <Consent source={resolved.source} labels={labels} aspectRatio={resolved.props.aspectRatio} onAccept={() => { setAccepted(true); resolved.props.onConsent?.(); }} />;
  }
  return <Player key={`${sourceKey(resolved.source)}|${resolved.props.videoId ?? resolved.props.mediaId ?? ''}`} {...resolved} />;
}

function ratioStyle(aspectRatio: string | undefined): string | undefined {
  const match = aspectRatio?.match(/^\s*(\d+(?:\.\d+)?)\s*[:/]\s*(\d+(?:\.\d+)?)\s*$/);
  return match ? `${match[1]} / ${match[2]}` : undefined;
}

function Consent({ source, labels, aspectRatio, onAccept }: { source: VideoSource; labels: Labels; aspectRatio: string | undefined; onAccept: () => void }) {
  const service = SERVICE[source.type];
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

function buildInterrupts(config: PresetConfig, viewer: Viewer | undefined): Interrupt[] {
  const { emailCapture, callToAction } = config;
  return [
    // Van een ingelogde kijker is het adres al bekend.
    ...(emailCapture.enabled && !viewer?.email && !hasGivenEmail() ? [{ id: EMAIL_INTERRUPT, at: emailCapture.at, repeats: false }] : []),
    ...(callToAction.enabled ? [{ id: CTA_INTERRUPT, at: callToAction.at, repeats: true }] : []),
  ];
}

function Player({ props, source, config }: Resolved) {
  const settings = usePrestigeSettings();
  const viewer = props.viewer ?? settings.viewer;
  const analytics = props.analytics ?? settings.analytics;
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
    hideYoutubeUi: config.behavior.hideYoutubeUi,
    onEnd: config.behavior.onEnd,
    analytics,
    ...(props.getToken && { getToken: props.getToken }),
    ...(props.onEvent && { onEvent: props.onEvent }),
  };
  const videoId = props.videoId ?? props.mediaId;
  const [controller] = useState(() => new PlayerController({ source, ...(videoId && { videoId }), ...controllerOptions }));

  // Eerst bijwerken, dan koppelen: de volgorde van deze effecten telt.
  useEffect(() => controller.update({ ...controllerOptions, interrupts: buildInterrupts(config, viewer) }));
  useEffect(() => {
    controller.attach(media.current!);
    return () => controller.detach();
  }, [controller]);
  useEffect(() => {
    onController?.(controller);
    return () => onController?.(null);
  }, [controller, onController]);

  const context = { controller, config, labels: settings.labels };
  return (
    <PlayerContext.Provider value={context}>
      <Shell props={props} source={source} viewer={viewer} mediaRef={media} onEmail={props.onEmail ?? settings.onEmail} />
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
      () => { /* Zonder stilstaand beeld blijft de achtergrond effen; de video zelf werkt gewoon. */ },
    );
    return () => request.abort();
    // De speler wordt opnieuw gemaakt als de bron wijzigt.
  }, [skip]);
  return props.performance === 'extreme' ? null : (direct ?? fetched);
}

function Poster({ url }: { url: string }) {
  const [source, setSource] = useState(url);
  const fallback = () => setSource((current) => current.replace('maxresdefault', 'hqdefault'));
  return (
    <img className="pp-poster" src={source} alt="" onError={fallback}
      // YouTube stuurt een grijs plaatje van 120 pixels als de grote versie niet bestaat.
      onLoad={(event) => { if (event.currentTarget.naturalWidth === 120) fallback(); }} />
  );
}

interface ShellProps {
  props: PrestigePlayerProps;
  source: VideoSource;
  viewer: Viewer | undefined;
  mediaRef: RefObject<HTMLDivElement | null>;
  onEmail: ((email: string, videoId: string) => Promise<void> | void) | undefined;
}

function Shell({ props, source, viewer, mediaRef, onEmail }: ShellProps) {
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
  const poster = usePoster(source, props);
  const audio = source.type === 'audio';
  const { sticky, dismiss } = useSticky(controller, slot, behavior.stickyOnScroll);
  const { mode, toggle: toggleFullscreen } = useFullscreen(controller, root);
  const { idle, wake, sleep } = useIdle(behavior.autoHide && playing && !audio);
  useFocusMode(controller, slot, behavior.focusMode, behavior.stickyOnScroll);

  const chapters = useMemo(() => resolveChapters(props.chapters), [props.chapters]);
  const title = props.title ?? '';
  const isFrame = ['youtube', 'vimeo', 'loom'].includes(source.type);
  const showStart = !playing && !interrupt && !error && !needsDirectTap && !buffering && config.controls.largePlay && !audio;
  // YouTube en Loom tonen eigen knoppen zolang de video stilstaat; het beeld ervoor houdt die verborgen.
  const showPoster = poster && !needsDirectTap && !previewing && (!started || !hasProgress);
  const thumbnail = source.type === 'cloudflare' && !props.getToken
    ? (time: number) => `${cloudflareBase(source)}/thumbnails/thumbnail.jpg?time=${time}s&height=144`
    : undefined;

  // De startknop en schermen over de video verdwijnen na gebruik. Zonder focus op de speler werken de sneltoetsen dan niet meer.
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

  return (
    <div className={['pp-slot', props.className].filter(Boolean).join(' ')} ref={slot}>
      <div ref={root} className="pp" data-skin={config.skin} data-audio={audio || undefined} data-sticky={sticky || undefined}
        data-fullscreen={mode !== 'off' || undefined} data-page={mode === 'page' || undefined} data-idle={idle || undefined}
        role="region" aria-label={title || controller.videoId} tabIndex={-1}
        style={styleVariables(style) as CSSProperties}
        onKeyDown={onKeyDown} onContextMenu={(event) => { if (!(event.target as HTMLElement).closest('input, a')) event.preventDefault(); }}
        onDragStart={(event) => event.preventDefault()} onPointerMove={wake} onFocus={wake} onPointerLeave={sleep}
        onPointerEnter={() => { if (props.performance !== 'extreme') void controller.load(); }}>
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
          {(config.watermark.enabled || mark) && started && <Watermark viewer={viewer} mark={mark} />}
          {(props.overlays ?? []).map((overlay) => <TimedOverlayView key={overlay.id} overlay={overlay} />)}
          {style.logo && !style.hideLogo && <Logo url={style.logo} link={style.logoLink} position={style.logoPosition} />}
          <Captions />
          {showStart && (
            <button type="button" className="pp-start" data-shape={style.playShape} data-pulse={style.playPulse || undefined} onClick={() => { focusPlayer(); void controller.play(); }} aria-label={title ? fill(labels.playVideo, { title }) : labels.play}>
              <PlayIcon />
            </button>
          )}
          {buffering && !interrupt && <Loader style={style} label={labels.loading} />}
          {!stacked && controls}
          {interrupt === EMAIL_INTERRUPT && <EmailCapture onEmail={onEmail} />}
          {interrupt === CTA_INTERRUPT && <CallToAction />}
          {error && (
            <div className="pp-modal" role="alert">
              <p className="pp-headline">{error}</p>
              <button type="button" className="pp-cta" onClick={() => controller.retry()}>{labels.retry}</button>
            </div>
          )}
          {sticky && <button type="button" className="pp-button pp-dismiss" aria-label={labels.close} onClick={dismiss}><CloseIcon /></button>}
        </div>
        {stacked && controls}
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
