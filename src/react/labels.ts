export const dutch = {
  play: 'Afspelen', pause: 'Pauzeren', replay: 'Opnieuw bekijken', rewind: '10 seconden terug', forward: '10 seconden vooruit',
  mute: 'Geluid uit', unmute: 'Geluid aan', volume: 'Volume', seek: 'Positie in de video', speed: 'Snelheid', normal: 'Normaal',
  quality: 'Kwaliteit', auto: 'Automatisch', chapters: 'Hoofdstukken', captions: 'Ondertitels', off: 'Uit', pip: 'Klein venster',
  fullscreen: 'Volledig scherm', exitFullscreen: 'Volledig scherm sluiten', loading: 'Video wordt geladen', retry: 'Opnieuw proberen',
  search: 'Zoeken in ondertitels', noResults: 'Niets gevonden', enableCaptions: 'Zet eerst ondertitels aan', close: 'Sluiten',
  tapForSound: 'Klik voor geluid', email: 'E-mailadres', invalidEmail: 'Vul een geldig e-mailadres in, zoals naam@voorbeeld.nl.',
  emailFailed: 'Versturen lukte niet. Probeer het nog eens.', sending: 'Bezig met versturen', skip: 'Overslaan', continue: 'Verder kijken',
  consentTitle: 'Deze video komt van {service}', consentText: '{service} kan cookies plaatsen zodra de video laadt.',
  consentButton: 'Accepteren en laden', upNext: 'Hierna: {title}', playNow: 'Nu afspelen', cancel: 'Annuleren',
  nowPlaying: 'Speelt nu', watched: 'Bekeken', subscribe: 'Abonneren', playVideo: 'Video afspelen: {title}',
  markRemoved: 'De video is gestopt omdat het watermerk is weggehaald.',
};

export type Labels = typeof dutch;

export const english: Labels = {
  play: 'Play', pause: 'Pause', replay: 'Watch again', rewind: 'Back 10 seconds', forward: 'Forward 10 seconds',
  mute: 'Mute', unmute: 'Unmute', volume: 'Volume', seek: 'Position in the video', speed: 'Speed', normal: 'Normal',
  quality: 'Quality', auto: 'Auto', chapters: 'Chapters', captions: 'Captions', off: 'Off', pip: 'Picture in picture',
  fullscreen: 'Fullscreen', exitFullscreen: 'Exit fullscreen', loading: 'Loading video', retry: 'Try again',
  search: 'Search captions', noResults: 'Nothing found', enableCaptions: 'Turn on captions first', close: 'Close',
  tapForSound: 'Click for sound', email: 'Email address', invalidEmail: 'Enter a valid email address, like name@example.com.',
  emailFailed: 'Sending failed. Try again.', sending: 'Sending', skip: 'Skip', continue: 'Keep watching',
  consentTitle: 'This video comes from {service}', consentText: '{service} may set cookies once the video loads.',
  consentButton: 'Accept and load', upNext: 'Up next: {title}', playNow: 'Play now', cancel: 'Cancel',
  nowPlaying: 'Now playing', watched: 'Watched', subscribe: 'Subscribe', playVideo: 'Play video: {title}',
  markRemoved: 'The video stopped because the watermark was removed.',
};

export function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match);
}
