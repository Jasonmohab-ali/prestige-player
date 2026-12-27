import { useEffect, useId, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { calendarFile } from '../core/calendar';
import { saveRegistration } from '../core/storage';
import { cityOf, dayIn, hasOwnStart, sessionStart, timeZoneName, timeZones, upcomingSessions, type Session } from '../core/schedule';
import { readableOn, standsOut } from '../core/style';
import type { PresetConfig, Registration, Viewer } from '../core/types';
import { usePlayer } from './context';
import { GiftIcon } from './icons';
import { fill, type Labels } from './labels';
import { buttonStyle, ContactForm, type OnEmail } from './Overlays';

export const REGISTER_INTERRUPT = 'register';
export const WAIT_INTERRUPT = 'wait';

const MINUTE = 60_000;

/** Name of the day a session falls on, for the viewer. */
function dayName(start: number, labels: Labels, timeZone: string): string {
  const days = dayIn(start, timeZone) - dayIn(Date.now(), timeZone);
  if (days === 0) return labels.today;
  if (days === 1) return labels.tomorrow;
  return new Intl.DateTimeFormat(labels.locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone }).format(start);
}

const clockTime = (start: number, labels: Labels, timeZone: string) => new Intl.DateTimeFormat(labels.locale, { hour: '2-digit', minute: '2-digit', timeZone }).format(start);

/** Sessions per day. They are already in order. */
function byDay(sessions: Session[], labels: Labels, timeZone: string): Array<{ day: string; list: Session[] }> {
  const days: Array<{ day: string; list: Session[] }> = [];
  for (const session of sessions) {
    const day = dayName(session.start, labels, timeZone);
    if (days.at(-1)?.day === day) days.at(-1)!.list.push(session);
    else days.push({ day, list: [session] });
  }
  return days;
}

const THEMES = { dark: { background: '#000000', color: '#ffffff' }, light: { background: '#ffffff', color: '#000000' } };

/** Colors of the screens. The text and the button always stay visible, also when only the background was chosen. */
export function screenFrame({ webinar, style }: PresetConfig) {
  const background = webinar.background || THEMES[webinar.theme].background;
  const color = webinar.color || (webinar.background ? readableOn(background) : THEMES[webinar.theme].color);
  const branded = style.brandColor && standsOut(style.brandColor, background) ? style.brandColor : null;
  const action = branded ?? color;
  return {
    className: 'pp-modal pp-webinar',
    'data-layout': webinar.layout,
    style: {
      '--pp-screen': background, '--pp-ink': color, '--pp-action': action,
      '--pp-on-action': (branded && style.onBrandColor) || readableOn(action),
      '--pp-screen-radius': `${webinar.radius}px`, ...(webinar.timerColor && { '--pp-timer': webinar.timerColor }),
      colorScheme: readableOn(background) === '#ffffff' ? 'dark' : 'light',
    } as CSSProperties,
  };
}

/** The side that shows whose webinar it is: photo, logo, heading, text and host. */
function Intro({ config, titleId, heading, text }: { config: PresetConfig; titleId: string; heading: string; text?: string }) {
  const { logo = config.style.logo, backgroundImage, hostName, hostRole, hostImage } = config.webinar;
  return (
    <>
      {backgroundImage && <><img className="pp-backdrop" src={backgroundImage} alt="" /><div className="pp-tone" /></>}
      <div className="pp-intro">
        {logo && <img className="pp-brand-logo" src={logo} alt="" />}
        <p className="pp-headline" id={titleId}>{heading}</p>
        {text && <p className="pp-intro-text">{text}</p>}
        {(hostName || hostImage) && (
          <p className="pp-host">
            {hostImage && <img src={hostImage} alt="" />}
            <span><b>{hostName}</b>{hostRole}</span>
          </p>
        )}
      </div>
    </>
  );
}

/** A screen in the look of the webinar screens. Also used where no video is loaded yet. */
export function ScreenFrame({ config, heading, children }: { config: PresetConfig; heading: string; children: ReactNode }) {
  const id = useId();
  return (
    <div {...screenFrame(config)} role="group" aria-labelledby={id}>
      <Intro config={config} titleId={id} heading={heading} />
      <div className="pp-form">{children}</div>
    </div>
  );
}

function Screen({ heading, children }: { heading: string; children: ReactNode }) {
  return <ScreenFrame config={usePlayer().config} heading={heading}>{children}</ScreenFrame>;
}

interface SessionPickerProps {
  sessions: Session[];
  selected: number;
  now: number;
  radius: number;
  onSelect: (start: number) => void;
}

function SessionPicker({ sessions, selected, now, radius, onSelect }: SessionPickerProps) {
  const { labels, timeZone } = usePlayer();
  const id = useId();
  const text = ({ start, soon }: Session) => {
    const time = clockTime(start, labels, timeZone);
    return soon ? fill(labels.startsSoon, { time, minutes: String(Math.max(1, Math.ceil((start - now) / MINUTE))) }) : time;
  };
  return (
    <>
      <label className="pp-field-label" htmlFor={id}>{labels.chooseTime}</label>
      <select id={id} value={selected} style={{ borderRadius: radius }} onChange={(event) => onSelect(Number(event.currentTarget.value))}>
        {byDay(sessions, labels, timeZone).map(({ day, list }) => (
          // The day stands in each option too, because a closed list shows only the option.
          <optgroup key={day} label={day}>
            {list.map((session) => <option key={session.start} value={session.start}>{`${day} ${text(session)}`}</option>)}
          </optgroup>
        ))}
      </select>
    </>
  );
}

export const momentText = (start: number, labels: Labels, timeZone: string) => new Intl.DateTimeFormat(labels.locale, { dateStyle: 'full', timeStyle: 'short', timeZone }).format(start);

/** Lets people see the times as they are somewhere else, for example while traveling. */
function TimeZonePicker({ at, radius }: { at: number; radius: number }) {
  const { config, labels, timeZone, setTimeZone } = usePlayer();
  const id = useId();
  const areas = useMemo(() => timeZones(timeZone), [timeZone]);
  if (!config.webinar.timeZonePicker) return <p className="pp-small">{labels.timeZone}: {timeZoneName(timeZone, at)}</p>;
  return (
    <div className="pp-zone">
      <label htmlFor={id}>{labels.timeZone}</label>
      <select id={id} value={timeZone} style={{ borderRadius: radius }} onChange={(event) => setTimeZone(event.currentTarget.value)}>
        {areas.map(({ area, zones }) => <optgroup key={area} label={area}>{zones.map((zone) => <option key={zone} value={zone}>{zone === timeZone ? timeZoneName(zone, at) : cityOf(zone)}</option>)}</optgroup>)}
      </select>
    </div>
  );
}

interface RegistrationFormProps {
  viewer: Viewer | undefined;
  onEmail: OnEmail | undefined;
  onRegistered: (registration: Registration) => void;
}

export function RegistrationForm({ viewer, onEmail, onRegistered }: RegistrationFormProps) {
  const { controller, config, labels, timeZone } = usePlayer();
  const settings = config.webinar;
  const { giveaway } = config;
  const [now, setNow] = useState(() => Date.now());
  const [chosen, setChosen] = useState<number | null>(null);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), MINUTE);
    return () => window.clearInterval(timer);
  }, []);
  const sessions = settings.schedule === 'choice' ? upcomingSessions(settings, now) : [];
  const selected = sessions.find(({ start }) => start === chosen)?.start ?? sessions[0]?.start;
  // One start for everybody: people want to know when it is before they register.
  const announced = hasOwnStart(settings) ? null : sessionStart(settings, null);
  // Without a session to choose, watching along begins right away.
  const extra = () => ({ timeZone, ...(hasOwnStart(settings) && { startsAt: new Date(selected ?? Date.now()).toISOString() }) });

  return (
    <ContactForm settings={settings} frame={screenFrame(config)} intro={(titleId) => <Intro config={config} titleId={titleId} heading={settings.headline} text={settings.text} />} askName={settings.askName} onEmail={onEmail} extra={extra}
      known={viewer?.email ? { email: viewer.email, ...(viewer.name && { name: viewer.name }) } : undefined}
      {...(selected !== undefined && { fields: <><SessionPicker sessions={sessions} selected={selected} now={now} radius={settings.radius} onSelect={setChosen} /><TimeZonePicker at={selected} radius={settings.radius} /></> })}
      {...(announced !== null && announced > now && { fields: <><p className="pp-moment">{labels.startsOn} {momentText(announced, labels, timeZone)}</p><TimeZonePicker at={announced} radius={settings.radius} /></> })}
      onDone={(registration) => {
        saveRegistration(controller.videoId, registration);
        onRegistered(registration);
        const start = sessionStart(settings, registration);
        // The player needs the start before it continues, so this does not wait for the next render.
        controller.update({ liveStart: settings.live ? start : null });
        controller.emit('register', registration.email);
        controller.resolveInterrupt(REGISTER_INTERRUPT, start !== null && start > Date.now() ? WAIT_INTERRUPT : undefined);
      }}>
      {giveaway.enabled && giveaway.announce && <p className="pp-gift"><GiftIcon />{fill(labels.freeWith, { title: giveaway.headline })}</p>}
      {settings.live && <p className="pp-small"><RecordingNote /></p>}
    </ContactForm>
  );
}

/** Says that the session is a recording. Cannot be left empty, so nobody thinks it is really live. */
function RecordingNote() {
  const { config, labels } = usePlayer();
  return <>{config.webinar.recordingNote.trim() || labels.recorded}</>;
}

/** Stays over the video during a live session. */
export function LiveNote({ start, corner }: { start: number; corner: 'left' | 'right' }) {
  const { labels, timeZone } = usePlayer();
  return <p className="pp-live" data-corner={corner}><b><RecordingNote /></b>{start <= Date.now() && <span>{fill(labels.since, { time: clockTime(start, labels, timeZone) })}</span>}</p>;
}

function OtherTime() {
  const { controller, config, labels } = usePlayer();
  if (config.webinar.schedule !== 'choice') return null;
  return <button type="button" className="pp-link" onClick={() => controller.showInterrupt(REGISTER_INTERRUPT)}>{labels.otherTime}</button>;
}

/** For whoever comes after the end, and for everybody once the video has finished. */
export function SessionOver({ title }: { title: string }) {
  const { controller, config, labels } = usePlayer();
  return (
    <Screen heading={title || labels.sessionOver}>
      {title && <p className="pp-moment">{labels.sessionOver}</p>}
      {config.webinar.replay && <button type="button" className="pp-cta" style={buttonStyle(config.webinar.buttonColor, config.webinar.buttonTextColor, config.webinar.radius)} onClick={() => controller.release()}>{labels.watchReplay}</button>}
      <div className="pp-links"><OtherTime /></div>
    </Screen>
  );
}

const SECOND = 1000;
const PARTS = [['days', 86_400], ['hours', 3600], ['minutes', 60], ['seconds', 1]] as const;

export function Countdown({ left, timer, labels }: { left: number; timer: PresetConfig['webinar']['timer']; labels: Labels }) {
  return (
    <div className="pp-countdown" data-timer={timer} role="timer">
      {PARTS.map(([unit, size], index) => {
        // Without whole days left, three figures say enough.
        if (unit === 'days' && left < size) return null;
        const larger = PARTS[index - 1]?.[1];
        return <span key={unit}><b>{String(Math.floor((larger ? left % larger : left) / size)).padStart(2, '0')}</b><i>{labels[unit]}</i></span>;
      })}
    </div>
  );
}

/** Countdown until the start. The video then begins by itself, or with one click where the browser asks for that. */
export function WaitingRoom({ start, title }: { start: number; title: string }) {
  const { controller, config, labels, timeZone } = usePlayer();
  const [now, setNow] = useState(() => Date.now());
  const left = Math.max(0, Math.ceil((start - now) / SECOND));

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), SECOND);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (left === 0) controller.resolveInterrupt(WAIT_INTERRUPT);
  }, [controller, left]);

  const moment = momentText(start, labels, timeZone);
  const download = () => {
    const url = URL.createObjectURL(new Blob([calendarFile({ start, title: title || config.webinar.headline, url: window.location.href })], { type: 'text/calendar' }));
    const link = Object.assign(document.createElement('a'), { href: url, download: 'webinar.ics' });
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Screen heading={title || labels.startsOn}>
      <p className="pp-moment">{title ? `${labels.startsOn} ${moment}` : moment}</p>
      <Countdown left={left} timer={config.webinar.timer} labels={labels} />
      <p className="pp-small">{labels.startsByItself}</p>
      <TimeZonePicker at={start} radius={config.webinar.radius} />
      <div className="pp-links">
        <button type="button" className="pp-link" onClick={download}>{labels.addToCalendar}</button>
        <OtherTime />
      </div>
      {config.webinar.live && <p className="pp-small"><RecordingNote /></p>}
    </Screen>
  );
}
