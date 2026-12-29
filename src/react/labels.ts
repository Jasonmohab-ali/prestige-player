import type { Language } from '../core/types';

export const english = {
  play: 'Play', pause: 'Pause', replay: 'Watch again', rewind: 'Back 10 seconds', forward: 'Forward 10 seconds',
  mute: 'Mute', unmute: 'Unmute', volume: 'Volume', seek: 'Position in the video', speed: 'Speed', normal: 'Normal',
  quality: 'Quality', auto: 'Auto', chapters: 'Chapters', captions: 'Captions', off: 'Off', pip: 'Picture in picture',
  fullscreen: 'Fullscreen', exitFullscreen: 'Exit fullscreen', loading: 'Loading video', retry: 'Try again',
  search: 'Search captions', noResults: 'Nothing found', enableCaptions: 'Turn on captions first', close: 'Close',
  tapForSound: 'Click for sound', settings: 'Settings', email: 'Email address', invalidEmail: 'Enter a valid email address, like name@example.com.',
  emailFailed: 'Sending failed. Try again.', sending: 'Sending', skip: 'Skip', continue: 'Keep watching',
  consentTitle: 'This video comes from {service}', consentText: '{service} may set cookies once the video loads.',
  consentButton: 'Accept and load', upNext: 'Up next: {title}', playNow: 'Play now', cancel: 'Cancel',
  nowPlaying: 'Now playing', watched: 'Watched', subscribe: 'Subscribe', playVideo: 'Play video: {title}',
  markRemoved: 'The video stopped because the watermark was removed.',
  anotherServer: 'another server', ownServer: 'the video server of this website', video: 'video', videos: 'videos',
  name: 'Name', invalidName: 'Enter your name.', startsOn: 'Starts on', startsByItself: 'Keep this page open. The video starts by itself.',
  chooseTime: 'Choose a time', otherTime: 'Choose another time', today: 'Today', tomorrow: 'Tomorrow', startsSoon: '{time}, starts in {minutes} min',
  timeZone: 'Time zone', freeWith: 'Free with your registration: {title}', recorded: 'Recorded training', since: 'Started at {time}', joinNow: 'Join now',
  sessionOver: 'This session is over', watchReplay: 'Watch the recording',
  measureTitle: 'May we measure how this page is used?', measureText: 'We would like to know which videos people watch and where our visitors come from. This uses cookies from {service}. The page works the same if you say no.', and: ' and ',
  measurePrivacy: 'Privacy statement', measureNo: 'No', measureYes: 'Yes', measureStatistics: 'Statistics only', measureAll: 'Yes, everything', measureChange: 'Privacy choice',
  addToCalendar: 'Add to calendar', days: 'days', hours: 'hours', minutes: 'minutes', seconds: 'seconds',
  secondsShort: '{seconds} s', fast: 'Double speed while you hold it', reconnecting: 'The connection was lost. The video continues by itself once it is back.',
  shortcuts: 'Keyboard shortcuts', spaceBar: 'Space', holdSpaceBar: 'Hold space', skipFive: '5 seconds back or forward', skipTen: '10 seconds back or forward', jumpTo: 'To 0 up to 90 percent of the video',
  /** How dates are written. */
  locale: 'en-GB',
  /** Messages from the player core, which are written in English, by their English text. */
  errors: {} as Record<string, string>,
};

export type Labels = typeof english;

export const dutch: Labels = {
  play: 'Afspelen', pause: 'Pauzeren', replay: 'Opnieuw bekijken', rewind: '10 seconden terug', forward: '10 seconden vooruit',
  mute: 'Geluid uit', unmute: 'Geluid aan', volume: 'Volume', seek: 'Positie in de video', speed: 'Snelheid', normal: 'Normaal',
  quality: 'Kwaliteit', auto: 'Automatisch', chapters: 'Hoofdstukken', captions: 'Ondertitels', off: 'Uit', pip: 'Klein venster',
  fullscreen: 'Volledig scherm', exitFullscreen: 'Volledig scherm sluiten', loading: 'Video wordt geladen', retry: 'Opnieuw proberen',
  search: 'Zoeken in ondertitels', noResults: 'Niets gevonden', enableCaptions: 'Zet eerst ondertitels aan', close: 'Sluiten',
  tapForSound: 'Klik voor geluid', settings: 'Instellingen', email: 'E-mailadres', invalidEmail: 'Vul een geldig e-mailadres in, zoals naam@voorbeeld.nl.',
  emailFailed: 'Versturen lukte niet. Probeer het nog eens.', sending: 'Bezig met versturen', skip: 'Overslaan', continue: 'Verder kijken',
  consentTitle: 'Deze video komt van {service}', consentText: '{service} kan cookies plaatsen zodra de video laadt.',
  consentButton: 'Accepteren en laden', upNext: 'Hierna: {title}', playNow: 'Nu afspelen', cancel: 'Annuleren',
  nowPlaying: 'Speelt nu', watched: 'Bekeken', subscribe: 'Abonneren', playVideo: 'Video afspelen: {title}',
  markRemoved: 'De video is gestopt omdat het watermerk is weggehaald.',
  anotherServer: 'een andere server', ownServer: 'de videoserver van deze website', video: 'video', videos: 'video\'s',
  name: 'Naam', invalidName: 'Vul je naam in.', startsOn: 'Begint op', startsByItself: 'Laat deze pagina open. De video start vanzelf.',
  chooseTime: 'Kies een tijd', otherTime: 'Kies een andere tijd', today: 'Vandaag', tomorrow: 'Morgen', startsSoon: '{time}, begint over {minutes} min',
  timeZone: 'Tijdzone', freeWith: 'Gratis bij je inschrijving: {title}', recorded: 'Opgenomen training', since: 'Bezig sinds {time}', joinNow: 'Doe mee',
  sessionOver: 'Deze sessie is voorbij', watchReplay: 'Bekijk de opname',
  measureTitle: 'Mogen we meten hoe deze pagina wordt gebruikt?', measureText: 'We willen graag weten welke video\'s mensen bekijken en waar onze bezoekers vandaan komen. Daarvoor zijn cookies van {service} nodig. De pagina werkt hetzelfde als je nee zegt.', and: ' en ',
  measurePrivacy: 'Privacyverklaring', measureNo: 'Nee', measureYes: 'Ja', measureStatistics: 'Alleen statistieken', measureAll: 'Ja, alles', measureChange: 'Privacykeuze',
  addToCalendar: 'Zet in agenda', days: 'dagen', hours: 'uur', minutes: 'minuten', seconds: 'seconden',
  secondsShort: '{seconds} s', fast: 'Dubbele snelheid zolang je vasthoudt', reconnecting: 'De verbinding viel weg. De video gaat vanzelf verder zodra die terug is.',
  shortcuts: 'Sneltoetsen', spaceBar: 'Spatie', holdSpaceBar: 'Spatie vasthouden', skipFive: '5 seconden terug of vooruit', skipTen: '10 seconden terug of vooruit', jumpTo: 'Naar 0 tot 90 procent van de video',
  locale: 'nl-NL',
  errors: {
    'The video could not be loaded.': 'De video kon niet worden geladen.',
    'The connection was lost while loading.': 'De verbinding viel weg tijdens het laden.',
    'This video cannot be played.': 'Deze video kan niet worden afgespeeld.',
    'This video was not found or is not supported.': 'Deze video is niet gevonden of wordt niet ondersteund.',
    'You do not have access to this video, or the link has expired.': 'Je hebt geen toegang tot deze video, of de link is verlopen.',
    'You do not have access to this video.': 'Je hebt geen toegang tot deze video.',
    'Video not found.': 'Video niet gevonden.',
    'This webinar has not started yet.': 'Dit webinar is nog niet begonnen.',
    'Playlist not found.': 'Afspeellijst niet gevonden.',
    'This browser is too old for protected video. Update it, or use iOS 17.1 or newer.': 'Deze browser is te oud voor beveiligde video. Werk hem bij, of gebruik iOS 17.1 of nieuwer.',
    'Loom does not respond. Is the video public?': 'Loom reageert niet. Staat de video op openbaar?',
    'YouTube will not play this video here. Usually the owner does not allow playback on other websites.': 'YouTube speelt deze video hier niet af. Meestal staat de eigenaar afspelen op andere websites niet toe.',
    'This YouTube video no longer exists or is private.': 'Deze YouTube-video bestaat niet meer of is privé.',
    'YouTube cannot play this video.': 'YouTube kan deze video niet afspelen.',
  },
};

export const labelsFor = (language: Language | undefined): Labels => (language === 'nl' ? dutch : english);

export function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match);
}
