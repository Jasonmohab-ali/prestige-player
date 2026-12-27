import { useEffect, useId, useState } from 'react';
import { calendarFile } from '../core/calendar';
import { saveRegistration } from '../core/storage';
import { hasOwnStart, sessionStart, upcomingSessions, type Session } from '../core/schedule';
import { parseTime } from '../core/time';
import type { Registration, Viewer } from '../core/types';
import { usePlayer, usePlayerState } from './context';
import { fill, type Labels } from './labels';
import { buttonStyle, ContactForm, safeHref, type OnEmail } from './Overlays';

export const REGISTER_INTERRUPT = 'register';
export const WAIT_INTERRUPT = 'wait';

const MINUTE = 60_000;
const DAY = 86_400_000;

/** Name of the day a session falls on, for the viewer. */
function dayName(start: number, labels: Labels): string {
  const midnight = new Date().setHours(0, 0, 0, 0);
  const days = Math.round((new Date(start).setHours(0, 0, 0, 0) - midnight) / DAY);
  if (days === 0) return labels.today;
  if (days === 1) return labels.tomorrow;
  return new Intl.DateTimeFormat(labels.locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(start);
}

export const clockTime = (start: number, labels: Labels) => new Intl.DateTimeFormat(labels.locale, { hour: '2-digit', minute: '2-digit' }).format(start);

/** Sessions per day. They are already in order. */
function byDay(sessions: Session[], labels: Labels): Array<{ day: string; list: Session[] }> {
  const days: Array<{ day: string; list: Session[] }> = [];
  for (const session of sessions) {
    const day = dayName(session.start, labels);
    if (days.at(-1)?.day === day) days.at(-1)!.list.push(session);
    else days.push({ day, list: [session] });
  }
  return days;
}

interface SessionPickerProps {
  sessions: Session[];
  selected: number;
  now: number;
  radius: number;
  onSelect: (start: number) => void;
}

function SessionPicker({ sessions, selected, now, radius, onSelect }: SessionPickerProps) {
  const { labels } = usePlayer();
  const id = useId();
  const text = ({ start, soon }: Session) => {
    const time = clockTime(start, labels);
    return soon ? fill(labels.startsSoon, { time, minutes: String(Math.max(1, Math.ceil((start - now) / MINUTE))) }) : time;
  };
  return (
    <>
      <label className="pp-field-label" htmlFor={id}>{labels.chooseTime}</label>
      <select id={id} value={selected} style={{ borderRadius: radius }} onChange={(event) => onSelect(Number(event.currentTarget.value))}>
        {byDay(sessions, labels).map(({ day, list }) => (
          // The day stands in each option too, because a closed list shows only the option.
          <optgroup key={day} label={day}>
            {list.map((session) => <option key={session.start} value={session.start}>{`${day} ${text(session)}`}</option>)}
          </optgroup>
        ))}
      </select>
    </>
  );
}

interface RegistrationFormProps {
  viewer: Viewer | undefined;
  onEmail: OnEmail | undefined;
  onRegistered: (registration: Registration) => void;
}

export function RegistrationForm({ viewer, onEmail, onRegistered }: RegistrationFormProps) {
  const { controller, config, labels } = usePlayer();
  const settings = config.webinar;
  const [now, setNow] = useState(() => Date.now());
  const [chosen, setChosen] = useState<number | null>(null);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), MINUTE);
    return () => window.clearInterval(timer);
  }, []);
  const sessions = settings.schedule === 'choice' ? upcomingSessions(settings, now) : [];
  const selected = sessions.find(({ start }) => start === chosen)?.start ?? sessions[0]?.start;
  const isElsewhere = selected !== undefined && Intl.DateTimeFormat().resolvedOptions().timeZone !== settings.timeZone;
  // Without a session to choose, watching along begins right away.
  const extra = () => (hasOwnStart(settings) ? { startsAt: new Date(selected ?? Date.now()).toISOString() } : {});

  return (
    <ContactForm settings={settings} text={settings.text} askName={settings.askName} onEmail={onEmail} extra={extra}
      known={viewer?.email ? { email: viewer.email, ...(viewer.name && { name: viewer.name }) } : undefined}
      {...(selected !== undefined && { fields: <SessionPicker sessions={sessions} selected={selected} now={now} radius={settings.radius} onSelect={setChosen} /> })}
      onDone={(registration) => {
        saveRegistration(controller.videoId, registration);
        onRegistered(registration);
        const start = sessionStart(settings, registration);
        // The player needs the start before it continues, so this does not wait for the next render.
        controller.update({ liveStart: settings.live ? start : null });
        controller.emit('register', registration.email);
        controller.resolveInterrupt(REGISTER_INTERRUPT, start !== null && start > Date.now() ? WAIT_INTERRUPT : undefined);
      }}>
      {isElsewhere && <p className="pp-small">{labels.ownTimeZone}</p>}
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
  const { labels } = usePlayer();
  return <p className="pp-live" data-corner={corner}><b><RecordingNote /></b>{start <= Date.now() && <span>{fill(labels.since, { time: clockTime(start, labels) })}</span>}</p>;
}

function OtherTime() {
  const { controller, config, labels } = usePlayer();
  if (config.webinar.schedule !== 'choice') return null;
  return <button type="button" className="pp-link" onClick={() => controller.showInterrupt(REGISTER_INTERRUPT)}>{labels.otherTime}</button>;
}

/** For whoever comes after the end, and for everybody once the video has finished. */
export function SessionOver() {
  const { controller, config, labels } = usePlayer();
  return (
    <div className="pp-modal" role="group" aria-label={labels.sessionOver}>
      <p className="pp-headline">{labels.sessionOver}</p>
      {config.webinar.replay && <button type="button" className="pp-cta" onClick={() => controller.release()}>{labels.watchReplay}</button>}
      <OtherTime />
    </div>
  );
}

const SECOND = 1000;
const PARTS = [['days', 86_400], ['hours', 3600], ['minutes', 60], ['seconds', 1]] as const;

/** Countdown until the start. The video then begins by itself, or with one click where the browser asks for that. */
export function WaitingRoom({ start, title }: { start: number; title: string }) {
  const { controller, config, labels } = usePlayer();
  const [now, setNow] = useState(() => Date.now());
  const left = Math.max(0, Math.ceil((start - now) / SECOND));

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), SECOND);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (left === 0) controller.resolveInterrupt(WAIT_INTERRUPT);
  }, [controller, left]);

  const moment = new Intl.DateTimeFormat(labels.locale, { dateStyle: 'full', timeStyle: 'short' }).format(start);
  const download = () => {
    const url = URL.createObjectURL(new Blob([calendarFile({ start, title: title || config.webinar.headline, url: window.location.href })], { type: 'text/calendar' }));
    const link = Object.assign(document.createElement('a'), { href: url, download: 'webinar.ics' });
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="pp-modal" role="group" aria-label={labels.startsOn}>
      <p className="pp-headline">{labels.startsOn}</p>
      <p className="pp-moment">{moment}</p>
      <div className="pp-countdown" role="timer">
        {PARTS.map(([unit, size], index) => {
          const larger = PARTS[index - 1]?.[1];
          return <span key={unit}><b>{String(Math.floor((larger ? left % larger : left) / size)).padStart(2, '0')}</b>{labels[unit]}</span>;
        })}
      </div>
      <p className="pp-small">{labels.startsByItself}</p>
      <button type="button" className="pp-link" onClick={download}>{labels.addToCalendar}</button>
      <OtherTime />
      {config.webinar.live && <p className="pp-small"><RecordingNote /></p>}
    </div>
  );
}

/** Whether the viewer has reached the moment of the offer. Going back does not hide it again. */
export function useStickyOffer(): boolean {
  const { controller, config } = usePlayer();
  const { enabled, at } = config.stickyOffer;
  const from = parseTime(at) ?? 0;
  const visible = usePlayerState((state) => enabled && state.started && state.reached >= from);
  useEffect(() => { if (visible) controller.emit('offer-show'); }, [controller, visible]);
  return visible;
}

export function StickyOffer({ floating }: { floating: boolean }) {
  const { controller, config } = usePlayer();
  const settings = config.stickyOffer;
  const href = safeHref(settings.link);
  return (
    <aside className="pp-offer" data-floating={floating || undefined} aria-label={settings.headline}
      style={{ ...(settings.background && { background: settings.background }), ...(settings.color && { color: settings.color }) }}>
      <div>
        <p className="pp-offer-title">{settings.headline}</p>
        {settings.text && <p className="pp-offer-text">{settings.text}</p>}
      </div>
      {href && (
        <a className="pp-cta" href={href} {...(settings.openInNewTab && { target: '_blank', rel: 'noopener' })}
          style={buttonStyle(settings.buttonColor, settings.buttonTextColor, settings.buttonRadius)}
          onClick={() => controller.emit('offer-click', href)}>{settings.buttonText}</a>
      )}
    </aside>
  );
}

