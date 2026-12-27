import type { ControlsConfig, Language, PresetConfig, PresetInput } from './types';

const ALL_CONTROLS: ControlsConfig = {
  largePlay: true, play: true, rewind: true, forward: true, progress: true, time: true, volume: true,
  speed: true, quality: true, chapters: true, captions: true, pip: true, fullscreen: true,
};

const BASE: PresetConfig = {
  skin: 'modern',
  controls: ALL_CONTROLS,
  behavior: {
    autoHide: true, timeDisplay: 'remaining', savePosition: false, captionsOnByDefault: false,
    focusMode: false, stickyOnScroll: false, onEnd: 'stop', noSkipAhead: false, hideYoutubeUi: false,
  },
  style: {
    font: 'page', radius: 8, borderWidth: 0, borderColor: '#ffffff', shadow: 'none',
    playShape: 'circle', playSize: 100, playPulse: false, posterDim: 0, showTitle: false,
    controlsOpacity: 85, controlsRadius: 6, controlSize: 100, progressHeight: 5,
    loader: 'ring', loaderSize: 100,
    hideLogo: false, logoPosition: 'top-right', logoSize: 130, logoOpacity: 100,
    captionStyle: 'default', captionBackground: '#000000', captionColor: '#ffffff', captionSize: 100,
  },
  emailCapture: {
    enabled: false, at: 0, allowSkip: false, headline: 'Enter your email address to watch',
    bottomText: '', buttonText: 'Play', radius: 6,
  },
  callToAction: {
    enabled: false, at: 100, showRewatch: true, headline: 'Want to know more?', bottomText: '', openInNewTab: false,
    showButton: true, buttonText: 'See the offer', buttonRadius: 6, backgroundOpacity: 75,
  },
  actionBar: { enabled: false, at: 0, text: '', button: 'none', buttonText: 'Read more', buttonRadius: 6 },
  webinar: {
    enabled: false, headline: 'Register to watch', text: '', askName: true, buttonText: 'Register', bottomText: '', radius: 6,
    schedule: 'date', times: '10:00, 19:30', weekdays: [1, 2, 3, 4, 5, 6, 7], timeZone: 'UTC', daysAhead: 7, soon: false, timeZonePicker: true,
    live: false, recordingNote: 'Recorded training', replay: false,
    theme: 'dark', layout: 'split', hostName: '', hostRole: '', timer: 'plain',
  },
  broadcast: {
    enabled: false, pollSeconds: 10, headline: 'The broadcast starts soon', waitingText: 'Keep this page open. The picture appears by itself.',
    pausedText: 'The picture has stopped. It comes back by itself when the broadcast continues.',
    overHeadline: 'The broadcast is over', overText: 'Thank you for watching.', replayText: 'Watch the recording',
    questions: false, questionsHeadline: 'Ask a question', questionsText: '', questionsButton: 'Send question',
    questionsThanks: 'Your question was sent.', askName: true,
  },
  reactions: { enabled: false, note: 'Reactions from the live session', items: [], visible: 4 },
  stickyOffer: {
    enabled: false, at: 0, headline: 'The offer', text: '', openInNewTab: true, buttonText: 'See the offer', buttonRadius: 6,
  },
  giveaway: {
    enabled: false, when: 'registration', at: 0, announce: true, headline: 'Your free gift', text: '', openInNewTab: true, buttonText: 'Download it', buttonRadius: 6,
  },
  upsell: {
    enabled: false, when: 'click', at: 0, headline: 'Goes well with it', text: '', openInNewTab: true, buttonText: 'Add this too', declineText: 'No thanks', buttonRadius: 6,
  },
  watermark: {
    enabled: false, text: '{email}', position: 'alternate', interval: 10, size: 100, color: '#ffffff', background: '#000000', opacity: 60,
  },
  search: { enabled: false, placeholder: 'Search captions', minLength: 2, threshold: 0.3 },
};

/** Default texts in another language than English. */
const TEXTS: Partial<Record<Language, PresetInput>> = {
  nl: {
    emailCapture: { headline: 'Vul je e-mailadres in om te kijken', buttonText: 'Afspelen' },
    callToAction: { headline: 'Meer weten?', buttonText: 'Bekijk het aanbod' },
    actionBar: { buttonText: 'Lees verder' },
    webinar: { headline: 'Schrijf je in om te kijken', buttonText: 'Inschrijven', recordingNote: 'Opgenomen training' },
    broadcast: {
      headline: 'De uitzending begint zo', waitingText: 'Laat deze pagina open. Het beeld verschijnt vanzelf.',
      pausedText: 'Het beeld is gestopt. Het komt vanzelf terug als de uitzending verdergaat.',
      overHeadline: 'De uitzending is voorbij', overText: 'Bedankt voor het kijken.', replayText: 'Bekijk de opname',
      questionsHeadline: 'Stel een vraag', questionsButton: 'Vraag versturen', questionsThanks: 'Je vraag is verstuurd.',
    },
    reactions: { note: 'Reacties uit de live sessie' },
    stickyOffer: { headline: 'Het aanbod', buttonText: 'Bekijk het aanbod' },
    giveaway: { headline: 'Je gratis cadeau', buttonText: 'Download' },
    upsell: { headline: 'Hoort er goed bij', buttonText: 'Neem dit erbij', declineText: 'Nee, bedankt' },
    search: { placeholder: 'Zoek in ondertitels' },
  },
};

export const defaultTexts = (language: Language | undefined): PresetInput | undefined => language && TEXTS[language];

export const builtInPresets: Record<string, PresetInput> = {
  default: {},
  course: { skin: 'stacked', behavior: { savePosition: true }, search: { enabled: true } },
  simple: { controls: { rewind: false, forward: false, speed: false, quality: false, pip: false, chapters: false } },
  minimal: {
    controls: {
      play: false, rewind: false, forward: false, progress: false, time: false, volume: false, speed: false,
      quality: false, chapters: false, captions: false, pip: false, fullscreen: false,
    },
  },
  webinar: {
    controls: { forward: false, speed: false, chapters: false },
    behavior: { noSkipAhead: true, savePosition: true, timeDisplay: 'elapsed' },
    webinar: { enabled: true },
  },
  youtube: { behavior: { hideYoutubeUi: true }, controls: { quality: false, pip: false } },
};

/** Stacks preset layers; the last one wins for each setting. */
export function mergePresets(...layers: Array<PresetInput | undefined>): PresetConfig {
  const result: PresetConfig = { ...BASE };
  for (const layer of layers) {
    if (!layer) continue;
    result.skin = layer.skin ?? result.skin;
    result.controls = { ...result.controls, ...layer.controls };
    result.behavior = { ...result.behavior, ...layer.behavior };
    result.style = { ...result.style, ...layer.style };
    result.emailCapture = { ...result.emailCapture, ...layer.emailCapture };
    result.callToAction = { ...result.callToAction, ...layer.callToAction };
    result.actionBar = { ...result.actionBar, ...layer.actionBar };
    result.webinar = { ...result.webinar, ...layer.webinar };
    result.broadcast = { ...result.broadcast, ...layer.broadcast };
    result.reactions = { ...result.reactions, ...layer.reactions };
    result.stickyOffer = { ...result.stickyOffer, ...layer.stickyOffer };
    result.giveaway = { ...result.giveaway, ...layer.giveaway };
    result.upsell = { ...result.upsell, ...layer.upsell };
    result.watermark = { ...result.watermark, ...layer.watermark };
    result.search = { ...result.search, ...layer.search };
  }
  return result;
}

export function resolvePreset(preset: string | PresetInput | undefined, custom: Record<string, PresetInput> = {}): PresetInput {
  if (typeof preset !== 'string') return preset ?? {};
  const found = custom[preset] ?? builtInPresets[preset];
  if (!found) throw new Error(`Preset "${preset}" does not exist.`);
  return found;
}
