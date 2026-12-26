import { useEffect, useState } from 'react';
import { calendarFile } from '../core/calendar';
import { saveRegistration } from '../core/storage';
import { parseTime } from '../core/time';
import type { Registration } from '../core/types';
import { usePlayer, usePlayerState } from './context';
import { buttonStyle, ContactForm, safeHref, type OnEmail } from './Overlays';

export const REGISTER_INTERRUPT = 'register';
export const WAIT_INTERRUPT = 'wait';

/** Start of a webinar in milliseconds, or null without a readable date. */
export function startOf(startsAt: string | undefined): number | null {
  const time = startsAt ? Date.parse(startsAt) : NaN;
  return Number.isNaN(time) ? null : time;
}

export function RegistrationForm({ onEmail, onRegistered }: { onEmail: OnEmail | undefined; onRegistered: (registration: Registration) => void }) {
  const { controller, config } = usePlayer();
  const settings = config.webinar;
  return (
    <ContactForm settings={settings} text={settings.text} askName={settings.askName} onEmail={onEmail}
      onDone={(registration) => {
        saveRegistration(controller.videoId, registration);
        onRegistered(registration);
        controller.emit('register', registration.email);
        controller.resolveInterrupt(REGISTER_INTERRUPT);
      }} />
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

