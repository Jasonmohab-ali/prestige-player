export type SourceType = 'cloudflare' | 'youtube' | 'vimeo' | 'loom' | 'hls' | 'file' | 'audio' | 'protected';

export interface VideoSource {
  type: SourceType;
  /** Video-id bij Cloudflare, YouTube, Vimeo en Loom; de volledige URL bij hls, file, audio en protected. */
  id: string;
  /** Klantcode uit customer-<code>.cloudflarestream.com. */
  customerCode?: string;
  /** Extra sleutel voor een niet-openbare Vimeo-video. */
  hash?: string;
}

export interface Chapter {
  time: number | string;
  title: string;
}

export interface CaptionTrack {
  src: string;
  label: string;
  lang: string;
}

export interface Cue {
  start: number;
  end: number;
  text: string;
}

export type OverlayPosition =
  | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'center';

/** Logo of tekst die gedurende een deel van de video in beeld staat. */
export interface TimedOverlay {
  id: string;
  text?: string;
  image?: string;
  alt?: string;
  link?: string;
  from?: number | string;
  to?: number | string;
  position?: OverlayPosition;
}

export type Skin = 'modern' | 'business' | 'stacked' | 'basic' | 'pill';
export type Performance = 'playback' | 'page' | 'extreme';

export interface ControlsConfig {
  largePlay: boolean;
  play: boolean;
  rewind: boolean;
  forward: boolean;
  progress: boolean;
  time: boolean;
  volume: boolean;
  speed: boolean;
  quality: boolean;
  chapters: boolean;
  captions: boolean;
  pip: boolean;
  fullscreen: boolean;
}

export interface BehaviorConfig {
  autoHide: boolean;
  timeDisplay: 'elapsed' | 'remaining';
  savePosition: boolean;
  captionsOnByDefault: boolean;
  /** Speelt alleen als het tabblad en de speler zichtbaar zijn. */
  focusMode: boolean;
  stickyOnScroll: boolean;
  onEnd: 'stop' | 'restart' | 'loop';
  /** Experimenteel: snijdt de titelbalk en het logo van YouTube buiten beeld. */
  hideYoutubeUi: boolean;
}

export interface StyleConfig {
  brandColor?: string;
  /** Tekst en symbolen op de merkkleur. Leeg: zwart of wit, wat het best leesbaar is. */
  onBrandColor?: string;
  background?: string;
  font: 'page' | 'system' | 'rounded' | 'serif' | 'mono';
  radius: number;
  borderWidth: number;
  borderColor: string;
  shadow: 'none' | 'soft' | 'strong';

  playShape: 'circle' | 'rounded' | 'square' | 'wide' | 'plain';
  /** Procenten van de gewone grootte. Geldt ook voor de andere maten hieronder die op Size eindigen. */
  playSize: number;
  playColor?: string;
  playIconColor?: string;
  playPulse: boolean;
  /** Maakt het stilstaande beeld donkerder, in procenten. */
  posterDim: number;
  /** Titel over het stilstaande beeld. */
  showTitle: boolean;

  controlsBackground?: string;
  controlsOpacity: number;
  controlsColor?: string;
  controlsRadius: number;
  controlSize: number;
  progressColor?: string;
  progressHeight: number;

  loader: 'ring' | 'dots' | 'bars' | 'pulse' | 'image' | 'none';
  loaderColor?: string;
  loaderSize: number;
  /** Eigen afbeelding of bewegende gif bij loader "image". */
  loaderImage?: string;

  logo?: string;
  logoLink?: string;
  hideLogo: boolean;
  logoPosition: OverlayPosition;
  /** Grootste breedte in pixels. */
  logoSize: number;
  logoOpacity: number;

  captionStyle: 'default' | 'full';
  captionBackground: string;
  captionColor: string;
  captionSize: number;
}

export interface EmailCaptureConfig {
  enabled: boolean;
  /** Moment in procenten van de video, 0 tot 100. */
  at: number;
  allowSkip: boolean;
  headline: string;
  bottomText: string;
  buttonText: string;
  buttonColor?: string;
  buttonTextColor?: string;
  radius: number;
}

export interface CallToActionConfig {
  enabled: boolean;
  at: number;
  showRewatch: boolean;
  headline: string;
  bottomText: string;
  link?: string;
  openInNewTab: boolean;
  showButton: boolean;
  buttonText: string;
  buttonColor?: string;
  buttonTextColor?: string;
  buttonRadius: number;
  backgroundOpacity: number;
}

export interface ActionBarConfig {
  enabled: boolean;
  at: number;
  text: string;
  background?: string;
  button: 'none' | 'custom' | 'youtube';
  buttonText: string;
  buttonLink?: string;
  /** Kanaal-id (UC...) of handle (@naam) voor de abonneerknop. */
  youtubeChannel?: string;
  buttonColor?: string;
  buttonTextColor?: string;
  buttonRadius: number;
}

export interface WatermarkConfig {
  enabled: boolean;
  /** Mag {email}, {name}, {id}, {date} en {domain} bevatten. */
  text: string;
  /** Afbeelding in plaats van of boven de tekst. */
  image?: string;
  /** alternate: springt steeds naar een andere hoek. */
  position: OverlayPosition | 'alternate';
  /** Seconden per hoek bij alternate. */
  interval: number;
  /** Procenten van de gewone grootte. */
  size: number;
  color: string;
  background: string;
  opacity: number;
}

export interface SearchConfig {
  enabled: boolean;
  placeholder: string;
  minLength: number;
  /** 0 = letterlijk, 1 = alles past. */
  threshold: number;
}

export interface PresetConfig {
  skin: Skin;
  controls: ControlsConfig;
  behavior: BehaviorConfig;
  style: StyleConfig;
  emailCapture: EmailCaptureConfig;
  callToAction: CallToActionConfig;
  actionBar: ActionBarConfig;
  watermark: WatermarkConfig;
  search: SearchConfig;
}

export type PresetInput = { [K in keyof PresetConfig]?: PresetConfig[K] extends object ? Partial<PresetConfig[K]> : PresetConfig[K] };

/** Een video zoals hij in de mediabibliotheek staat. */
export interface MediaItem {
  src: string | VideoSource;
  title?: string;
  description?: string;
  poster?: string;
  chapters?: Chapter[];
  captions?: CaptionTrack[];
  overlays?: TimedOverlay[];
  /** Bijvoorbeeld "16:9", "9:16" of "1:1". */
  aspectRatio?: string;
  preset?: string | PresetInput;
  /** Past losse onderdelen van de preset aan voor alleen deze video. */
  options?: PresetInput;
  autoplay?: boolean;
  /** Speelt zonder geluid als voorproefje; een klik start de video met geluid. */
  mutedPreview?: boolean;
  /** Herhaalt alleen de eerste seconden als voorproefje. */
  previewSeconds?: number;
  /** Afbeelding over de gedempte voorvertoning. */
  previewImage?: string;
  previewCaptions?: boolean;
}

export interface Viewer {
  id?: string;
  email?: string;
  name?: string;
}

export interface Quality {
  id: number;
  label: string;
}

export interface CaptionOption {
  id: string;
  label: string;
  lang: string;
}

export interface Capabilities {
  rate: boolean;
  pip: boolean;
  quality: boolean;
}

/** Wat een bron over het afspelen meldt. */
export interface MediaState {
  ready: boolean;
  playing: boolean;
  buffering: boolean;
  ended: boolean;
  currentTime: number;
  duration: number;
  buffered: number;
  volume: number;
  muted: boolean;
  rate: number;
  qualities: Quality[];
  quality: number;
  nativeCaptions: CaptionOption[];
  capabilities: Capabilities;
  /** Verplicht watermerk bij een video met kopieerslot: wie er kijkt en de kijkcode. */
  mark: string | null;
  error: string | null;
}

export type PlayerEventType =
  | 'ready' | 'play' | 'pause' | 'seek' | 'milestone' | 'ended' | 'complete' | 'error'
  | 'email' | 'email-skip' | 'cta-show' | 'cta-click' | 'action-click' | 'chapter' | 'overlay-click';

export interface PlayerEvent {
  type: PlayerEventType;
  videoId: string;
  sessionId: string;
  time: number;
  duration: number;
  /** Positie in de video in procenten. Bij milestone: 10, 20, ... 100. */
  percent: number;
  /** Deel van de video dat echt bekeken is, dus zonder overgeslagen stukken. */
  watchedPercent: number;
  /** E-mailadres, hoofdstuktitel, link of foutmelding, afhankelijk van het type. */
  detail?: string;
}

export interface ViewReport {
  sessionId: string;
  videoId: string;
  title?: string;
  duration: number;
  secondsWatched: number;
  percentReached: number;
  /** 100 tekens, per procent van de video '1' (bekeken) of '0'. */
  buckets: string;
}

export interface AnalyticsAdapter {
  onEvent?: (event: PlayerEvent) => void;
  /** Komt elke 15 seconden tijdens het kijken en bij het verlaten van de pagina. */
  onReport?: (report: ViewReport, leaving: boolean) => void;
}
