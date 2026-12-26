interface CalendarEvent {
  /** Start in milliseconds. */
  start: number;
  title: string;
  /** Page where the video starts. */
  url: string;
}

const HOUR = 3_600_000;
const stamp = (time: number) => new Date(time).toISOString().replace(/[-:]|\.\d{3}/g, '');
const escapeText = (text: string) => text.replace(/[\\;,]/g, (character) => `\\${character}`).replace(/\r?\n/g, '\\n');

/** Appointment for any calendar app, with a reminder fifteen minutes in advance. */
export function calendarFile({ start, title, url }: CalendarEvent): string {
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Prestige Player//EN',
    'BEGIN:VEVENT', `UID:${stamp(start)}-${encodeURIComponent(url).slice(-60)}`, `DTSTAMP:${stamp(Date.now())}`,
    `DTSTART:${stamp(start)}`, `DTEND:${stamp(start + HOUR)}`, `SUMMARY:${escapeText(title)}`, `DESCRIPTION:${escapeText(url)}`, `URL:${url}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escapeText(title)}`, 'TRIGGER:-PT15M', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n');
}
