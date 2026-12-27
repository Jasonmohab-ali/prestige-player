export type SourceType = 'cloudflare' | 'youtube' | 'vimeo' | 'loom' | 'hls' | 'file' | 'audio' | 'protected';

export interface VideoSource {
  type: SourceType;
  /** Video id at Cloudflare, YouTube, Vimeo and Loom; the full URL for hls, file, audio and protected. */
  id: string;
  /** Customer code from customer-<code>.cloudflarestream.com. */
  customerCode?: string;
  /** Extra key for an unlisted Vimeo video. */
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

/** Logo or text shown during part of the video. */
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
  /** Only plays while the tab and the player are visible. */
  focusMode: boolean;
  stickyOnScroll: boolean;
  onEnd: 'stop' | 'restart' | 'loop';
  /** Viewers can go back, but not further than they have watched. Also limits the speed to normal. */
  noSkipAhead: boolean;
  /** Experimental: crops the YouTube title bar and logo out of view. */
  hideYoutubeUi: boolean;
}

export interface StyleConfig {
  brandColor?: string;
  /** Text and icons on the brand color. Empty: black or white, whichever reads best. */
  onBrandColor?: string;
  background?: string;
  font: 'page' | 'system' | 'rounded' | 'serif' | 'mono';
  radius: number;
  borderWidth: number;
  borderColor: string;
  shadow: 'none' | 'soft' | 'strong';

  playShape: 'circle' | 'rounded' | 'square' | 'wide' | 'plain';
  /** Percent of the normal size. Also applies to the other sizes below that end in Size. */
  playSize: number;
  playColor?: string;
  playIconColor?: string;
  playPulse: boolean;
  /** Darkens the poster image, in percent. */
  posterDim: number;
  /** Title over the poster image. */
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
  /** Own image or animated gif with loader "image". */
  loaderImage?: string;

  logo?: string;
  logoLink?: string;
  hideLogo: boolean;
  logoPosition: OverlayPosition;
  /** Maximum width in pixels. */
  logoSize: number;
  logoOpacity: number;

  captionStyle: 'default' | 'full';
  captionBackground: string;
  captionColor: string;
  captionSize: number;
}

export interface EmailCaptureConfig {
  enabled: boolean;
  /** Moment in percent of the video, 0 to 100. */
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
  /** Channel id (UC...) or handle (@name) for the subscribe button. */
  youtubeChannel?: string;
  buttonColor?: string;
  buttonTextColor?: string;
  buttonRadius: number;
}

/** Registration before the video, optionally with a fixed start. */
export interface WebinarConfig {
  enabled: boolean;
  headline: string;
  text: string;
  askName: boolean;
  buttonText: string;
  /** Below the button, for example what you use the address for. */
  bottomText: string;
  /** date: one start for everybody. choice: viewers pick a session when they register. */
  schedule: 'date' | 'choice';
  /** Date and time with time zone, such as 2027-03-01T19:30:00+01:00. Until then viewers see a countdown. For schedule "date". */
  startsAt?: string;
  /** Daily start times for schedule "choice", such as "10:00, 19:30". */
  times: string;
  /** Days with sessions: 1 is Monday, 7 is Sunday. */
  weekdays: number[];
  /** Time zone of the start times, such as Europe/Amsterdam. Viewers see them in their own. */
  timeZone: string;
  /** How many days ahead viewers can choose. */
  daysAhead: number;
  /** Also offers a session at the next quarter of an hour. */
  soon: boolean;
  /** Viewers can see the times in another time zone than the one of their device. */
  timeZonePicker: boolean;
  /** Everybody watches along with the clock: joining late means joining further on, without pausing or seeking. */
  live: boolean;
  /** Always visible during a live session, because viewers must know that they watch a recording. */
  recordingNote: string;
  /** After the session people can still watch at their own pace. */
  replay: boolean;
  /** Look of the screens around the webinar: white on black, or black on white. */
  theme: 'dark' | 'light';
  /** split: your story on the left, the form or the timer on the right. Narrow players always use center. */
  layout: 'split' | 'center';
  /** Your logo on these screens. Without one, the logo of the player is used. */
  logo?: string;
  /** Background and text color. Empty: those of the theme. */
  background?: string;
  color?: string;
  /** Photo behind the screens, toned down by the background color so the text stays readable. */
  backgroundImage?: string;
  hostName: string;
  hostRole: string;
  hostImage?: string;
  /** plain: large figures. boxes: every figure in its own box. clock: one line with colons. */
  timer: 'plain' | 'boxes' | 'clock';
  timerColor?: string;
  buttonColor?: string;
  buttonTextColor?: string;
  radius: number;
}

/** Card below the video with a button. */
export interface CardConfig {
  enabled: boolean;
  headline: string;
  text: string;
  link?: string;
  openInNewTab: boolean;
  buttonText: string;
  background?: string;
  color?: string;
  buttonColor?: string;
  buttonTextColor?: string;
  buttonRadius: number;
}

/** Offer that appears at a moment and then stays, while the video plays on. */
export interface StickyOfferConfig extends CardConfig {
  /** Seconds or text such as "42:10". */
  at: number | string;
}

/** Something free for the people who watch, such as a checklist or template. */
export interface GiveawayConfig extends CardConfig {
  /** registration: right after registering, also during the countdown. moment: from `at` on. end: after the video. */
  when: 'registration' | 'moment' | 'end';
  at: number | string;
  image?: string;
  /** Names the giveaway on the registration form, as a reason to register. */
  announce: boolean;
}

/** Second offer that takes the place of the first one. */
export interface UpsellConfig extends CardConfig {
  /** click: once someone has clicked the first offer. moment: from `at` on. */
  when: 'click' | 'moment';
  at: number | string;
  image?: string;
  /** Closes the upsell and brings back the first offer. Empty: no such button. */
  declineText: string;
}

export interface WatermarkConfig {
  enabled: boolean;
  /** May contain {email}, {name}, {id}, {date} and {domain}. */
  text: string;
  /** Image instead of or above the text. */
  image?: string;
  /** alternate: keeps moving to another corner. */
  position: OverlayPosition | 'alternate';
  /** Seconds per corner with alternate. */
  interval: number;
  /** Percent of the normal size. */
  size: number;
  color: string;
  background: string;
  opacity: number;
}

export interface SearchConfig {
  enabled: boolean;
  placeholder: string;
  minLength: number;
  /** 0 = literal, 1 = everything matches. */
  threshold: number;
}

/**
 * A real live broadcast. Not the same as `webinar.live`, which plays a recording along with the clock.
 * The stream comes from `statusUrl`, from `getBroadcast` on the player, or else from `src`.
 */
export interface BroadcastConfig {
  enabled: boolean;
  /**
   * Address that says whether the broadcast is on air. It answers `{ state, src, startsAt }` as JSON.
   * The lifecycle address of a Cloudflare Stream live input works as it is.
   */
  statusUrl?: string;
  /** Planned start as an ISO date, for the countdown. The status may give its own. */
  startsAt?: string;
  /** Planned end as an ISO date. After it, a broadcast that is off air counts as over. */
  endsAt?: string;
  /** Seconds between two checks of the status. */
  pollSeconds: number;
  headline: string;
  waitingText: string;
  /** Shown when the picture stopped after it was on air. */
  pausedText: string;
  overHeadline: string;
  overText: string;
  /** Link on the end screen, for example to the recording. */
  replayLink?: string;
  replayText: string;
  /** Form below the video to send a question to the host. */
  questions: boolean;
  /** Address that receives each question as JSON. Not needed with `onQuestion` or a video from the admin. */
  questionsUrl?: string;
  questionsHeadline: string;
  questionsText: string;
  questionsButton: string;
  questionsThanks: string;
  askName: boolean;
}

export type BroadcastState = 'waiting' | 'live' | 'over';

/** What the status address or `getBroadcast` answers. */
export interface BroadcastStatus {
  state: BroadcastState;
  /** The live stream, as a link or a source. Required while on air unless the player has its own `src`. */
  src?: string;
  /** Planned start, as an ISO date or in milliseconds. */
  startsAt?: string | number;
}

/** A question from a viewer during a broadcast. */
export interface Question {
  question: string;
  name?: string;
  /** Known when the website or a form told the player who is watching. */
  email?: string;
  videoId: string;
  /** Seconds since the viewer's picture started, when on air. */
  at?: number;
  page: string;
}

/** One reaction that was really given during an earlier session. */
export interface Reaction {
  /** Moment in the recording, in seconds or as "12:30". */
  at: number | string;
  text: string;
  name?: string;
}

/** Reactions from an earlier session that pass by at their own moment while the recording plays. */
export interface ReactionsConfig {
  enabled: boolean;
  /** Says where the reactions come from. Cannot be left empty, so nobody takes them for a live chat. */
  note: string;
  items: Reaction[];
  /** How many stay visible at once. */
  visible: number;
}

export interface PresetConfig {
  skin: Skin;
  controls: ControlsConfig;
  behavior: BehaviorConfig;
  style: StyleConfig;
  emailCapture: EmailCaptureConfig;
  callToAction: CallToActionConfig;
  actionBar: ActionBarConfig;
  webinar: WebinarConfig;
  broadcast: BroadcastConfig;
  reactions: ReactionsConfig;
  stickyOffer: StickyOfferConfig;
  giveaway: GiveawayConfig;
  upsell: UpsellConfig;
  watermark: WatermarkConfig;
  search: SearchConfig;
}

export type PresetInput = { [K in keyof PresetConfig]?: PresetConfig[K] extends object ? Partial<PresetConfig[K]> : PresetConfig[K] };

/** Languages the player has its own texts for. */
export type Language = 'en' | 'nl';

/** A video as stored in the media library. */
export interface MediaItem {
  src: string | VideoSource;
  title?: string;
  description?: string;
  poster?: string;
  chapters?: Chapter[];
  captions?: CaptionTrack[];
  overlays?: TimedOverlay[];
  /** For example "16:9", "9:16" or "1:1". */
  aspectRatio?: string;
  preset?: string | PresetInput;
  /** Changes individual parts of the preset for this video only. */
  options?: PresetInput;
  autoplay?: boolean;
  /** Plays muted as a preview; a click starts the video with sound. */
  mutedPreview?: boolean;
  /** Repeats only the first seconds as a preview. */
  previewSeconds?: number;
  /** Image over the muted preview. */
  previewImage?: string;
  previewCaptions?: boolean;
  /** Shows the compact audio player. Only needed when the link itself does not end in .mp3 or similar. */
  audio?: boolean;
  /** Language of the buttons and messages. */
  language?: Language;
}

export interface Viewer {
  id?: string;
  email?: string;
  name?: string;
}

/** What a viewer filled in to watch a webinar. */
export interface Registration {
  email: string;
  name?: string;
  /** Session the viewer chose, as an ISO date. */
  startsAt?: string;
  /** Time zone the viewer sees the times in, such as Europe/Amsterdam. */
  timeZone?: string;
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

/** What a source reports about playback. */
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
  /** Mandatory watermark for a video with a copy lock: who is watching and the viewer code. */
  mark: string | null;
  error: string | null;
}

export type PlayerEventType =
  | 'ready' | 'play' | 'pause' | 'seek' | 'milestone' | 'watched' | 'ended' | 'complete' | 'error'
  | 'email' | 'email-skip' | 'register' | 'question' | 'offer-show' | 'offer-click' | 'giveaway-show' | 'giveaway-click' | 'upsell-show' | 'upsell-click' | 'upsell-decline' | 'cta-show' | 'cta-click' | 'action-click' | 'chapter' | 'overlay-click';

export interface PlayerEvent {
  type: PlayerEventType;
  videoId: string;
  title?: string;
  sessionId: string;
  time: number;
  duration: number;
  /** Position in the video in percent. For milestone: 10, 20, ... 100. */
  percent: number;
  /** Part of the video that was really watched, so without skipped parts. */
  watchedPercent: number;
  /** Email address, chapter title, link, percentage or error message, depending on the type. */
  detail?: string;
  /** Only for error: the video itself stopped, instead of only the captions or picture in picture. */
  fatal?: boolean;
}

export interface ViewReport {
  sessionId: string;
  videoId: string;
  title?: string;
  duration: number;
  secondsWatched: number;
  percentReached: number;
  /** 100 characters, per percent of the video '1' (watched) or '0'. */
  buckets: string;
  /** Email address, id or name, when the website or the email form told the player who is watching. */
  viewer?: string;
}

export interface AnalyticsAdapter {
  onEvent?: (event: PlayerEvent) => void;
  /** Arrives every 15 seconds while watching and when leaving the page. */
  onReport?: (report: ViewReport, leaving: boolean) => void;
}
