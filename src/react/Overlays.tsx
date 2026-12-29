import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent, type ReactNode, type RefObject } from 'react';
import { rememberEmailGiven } from '../core/storage';
import { readableOn } from '../core/style';
import { parseTime, percentOf } from '../core/time';
import { fillTemplate } from '../core/watermark';
import type { Registration, TimedOverlay, Viewer } from '../core/types';
import { usePlayer, usePlayerState } from './context';
import { ReplayIcon } from './icons';
import { useFocus } from './use-focus';

export const EMAIL_INTERRUPT = 'email';
export const CTA_INTERRUPT = 'cta';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Only lets regular links through, so no javascript: addresses from a database. */
export function safeHref(link: string | undefined): string | undefined {
  return link && /^(https?:|mailto:|tel:|\/|#|\.)/i.test(link.trim()) ? link.trim() : undefined;
}

export const buttonStyle = (color?: string, text?: string, radius?: number): CSSProperties => ({
  ...(color && { background: color, color: text || readableOn(color) }), ...(!color && text && { color: text }), ...(radius !== undefined && { borderRadius: radius }),
});

export function Captions() {
  const text = usePlayerState((state) => state.cueText);
  const { config } = usePlayer();
  if (!text) return null;
  return (
    <div className="pp-captions" data-style={config.style.captionStyle}>
      <span>{text}</span>
    </div>
  );
}

export type OnEmail = (email: string, videoId: string, details?: { name?: string; startsAt?: string; timeZone?: string; optIn?: boolean }) => Promise<void> | void;

interface ContactFormProps {
  settings: { headline: string; bottomText: string; optInText?: string; buttonText: string; buttonColor?: string; buttonTextColor?: string; radius: number };
  /** Takes the place of the heading; use the id for the element that names the form. */
  intro?: (titleId: string) => ReactNode;
  /** Look of the form as a screen of its own. */
  frame?: { className: string; style: CSSProperties; 'data-layout'?: string };
  askName?: boolean;
  /** Only for a form that follows a click, otherwise the page would scroll to it. */
  takesFocus?: boolean;
  onEmail: OnEmail | undefined;
  /** Someone whose address is already known only has to answer the extra fields. */
  known?: { email: string; name?: string } | undefined;
  /** Extra fields above the name. */
  fields?: ReactNode;
  /** What the extra fields add to the registration, read when sending. */
  extra?: () => { startsAt?: string; timeZone?: string };
  onDone: (registration: Registration) => void;
  children?: ReactNode;
}

/** Asks for an email address, and a name if you want that too. Continues only after the address has been stored. */
export function ContactForm({ settings, intro, frame, askName, takesFocus, known, fields, extra, onEmail, onDone, children }: ContactFormProps) {
  const { controller, labels } = usePlayer();
  const [isSending, setSending] = useState(false);
  const [error, setError] = useState<{ field: 'name' | 'email' | null; text: string } | null>(null);
  const id = useId();
  const emailInput = useFocus<HTMLInputElement>(takesFocus ?? false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = known?.email ?? String(data.get('email') ?? '').trim();
    const name = known ? (known.name ?? '') : String(data.get('name') ?? '').trim();
    if (!known && askName && !name) return setError({ field: 'name', text: labels.invalidName });
    if (!EMAIL_PATTERN.test(email)) return setError({ field: 'email', text: labels.invalidEmail });
    setSending(true);
    setError(null);
    try {
      if (!onEmail) throw new Error('Set onEmail to receive email addresses.');
      // Only a form that showed the checkbox reports an answer, so "not asked" stays apart from "no".
      const details = { ...(name && { name }), ...extra?.(), ...(settings.optInText && { optIn: data.get('optIn') === 'on' }) };
      await (Object.keys(details).length > 0 ? onEmail(email, controller.videoId, details) : onEmail(email, controller.videoId));
      controller.identify(email);
      onDone({ email, ...details });
    } catch (cause) {
      console.error('Prestige Player:', cause);
      setError({ field: null, text: labels.emailFailed });
      setSending(false);
    }
  };
  const field = (name: 'name' | 'email') => ({
    id: `${id}-${name}`, name, placeholder: labels[name], 'aria-invalid': error?.field === name,
    'aria-describedby': error?.field === name ? `${id}-error` : undefined, style: { borderRadius: settings.radius },
  });

  return (
    <form {...frame} className={frame?.className ?? 'pp-modal'} noValidate aria-labelledby={`${id}-title`} onSubmit={(event) => void submit(event)}>
      {intro ? intro(`${id}-title`) : <p className="pp-headline" id={`${id}-title`}>{settings.headline}</p>}
      <div className="pp-form">
        <div className="pp-field" data-stacked={askName || fields || settings.optInText ? true : undefined}>
          {fields}
          {!known && askName && (
            <>
              <label className="pp-sr" htmlFor={`${id}-name`}>{labels.name}</label>
              <input {...field('name')} type="text" autoComplete="name" maxLength={120} />
            </>
          )}
          {!known && (
            <>
              <label className="pp-sr" htmlFor={`${id}-email`}>{labels.email}</label>
              <input {...field('email')} ref={emailInput} type="email" autoComplete="email" />
            </>
          )}
          {settings.optInText && (
            <label className="pp-check">
              <input type="checkbox" name="optIn" />
              <span>{settings.optInText}</span>
            </label>
          )}
          <button type="submit" className="pp-cta" disabled={isSending} style={buttonStyle(settings.buttonColor, settings.buttonTextColor, settings.radius)}>
            {isSending ? labels.sending : settings.buttonText}
          </button>
        </div>
        {error && <p className="pp-error" id={`${id}-error`} role="alert">{error.text}</p>}
        {settings.bottomText && <p className="pp-small">{settings.bottomText}</p>}
        {children}
      </div>
    </form>
  );
}

export function EmailCapture({ onEmail }: { onEmail: OnEmail | undefined }) {
  const { controller, config, labels } = usePlayer();
  const settings = config.emailCapture;
  return (
    <ContactForm settings={settings} takesFocus onEmail={onEmail}
      onDone={({ email }) => {
        rememberEmailGiven();
        controller.emit('email', email);
        controller.resolveInterrupt(EMAIL_INTERRUPT);
      }}>
      {settings.allowSkip && (
        <button type="button" className="pp-link" onClick={() => { controller.emit('email-skip'); controller.resolveInterrupt(EMAIL_INTERRUPT); }}>{labels.skip}</button>
      )}
    </ContactForm>
  );
}

export function CallToAction() {
  const { controller, config, labels, onTakeOffer } = usePlayer();
  const settings = config.callToAction;
  const ended = usePlayerState((state) => state.ended);
  const live = usePlayerState((state) => state.live);
  const href = safeHref(settings.link);
  useEffect(() => controller.emit('cta-show'), [controller]);

  return (
    <div className="pp-modal" role="group" aria-label={settings.headline} style={{ '--pp-shade': `${settings.backgroundOpacity}%` } as CSSProperties}>
      <p className="pp-headline">{settings.headline}</p>
      {settings.bottomText && <p className="pp-small">{settings.bottomText}</p>}
      {settings.showButton && href && (
        <a className="pp-cta" href={href} {...(settings.openInNewTab && { target: '_blank', rel: 'noopener' })}
          style={buttonStyle(settings.buttonColor, settings.buttonTextColor, settings.buttonRadius)}
          onClick={() => { controller.emit('cta-click', href); onTakeOffer(); }}>{settings.buttonText}</a>
      )}
      {ended && !live
        ? settings.showRewatch && <button type="button" className="pp-link" onClick={() => controller.replay()}><ReplayIcon />{labels.replay}</button>
        : <button type="button" className="pp-link" onClick={() => controller.resolveInterrupt(CTA_INTERRUPT)}>{ended ? labels.close : labels.continue}</button>}
    </div>
  );
}

export function ActionBar() {
  const { controller, config } = usePlayer();
  const settings = config.actionBar;
  const visible = usePlayerState((state) => state.started && percentOf(state.currentTime, state.duration) >= settings.at);
  if (!visible) return null;
  const channel = settings.youtubeChannel;
  const href = settings.button === 'youtube' && channel
    ? `https://www.youtube.com/${channel.startsWith('@') ? channel : `channel/${channel}`}?sub_confirmation=1`
    : safeHref(settings.buttonLink);
  return (
    <div className="pp-actionbar" style={settings.background ? { background: settings.background } : undefined}>
      <span>{settings.text}</span>
      {settings.button !== 'none' && href && (
        <a className="pp-cta" href={href} {...(settings.button === 'youtube' && { target: '_blank', rel: 'noopener' })}
          style={buttonStyle(settings.buttonColor ?? (settings.button === 'youtube' ? '#c00' : undefined), settings.buttonTextColor, settings.buttonRadius)}
          onClick={() => controller.emit('action-click', href)}>{settings.buttonText}</a>
      )}
    </div>
  );
}

/** A mandatory watermark stays readable, even if the style makes it almost transparent. */
const MIN_MARK_OPACITY = 40;
const CORNERS = ['top-left', 'top-right', 'bottom-right', 'bottom-left'] as const;

/** Stops the video as soon as someone removes or hides a mandatory watermark. */
function useGuardedMark(element: RefObject<HTMLDivElement | null>, mark: string | null) {
  const { controller, labels } = usePlayer();
  useEffect(() => {
    if (!mark) return;
    const timer = window.setInterval(() => {
      const node = element.current;
      if (!node || !controller.getState().playing) return;
      const box = node.getBoundingClientRect();
      const frame = node.closest('.pp')?.getBoundingClientRect();
      const inside = frame && box.width > 0 && box.right > frame.left && box.left < frame.right && box.bottom > frame.top && box.top < frame.bottom;
      const visible = inside && node.textContent?.includes(mark) && node.checkVisibility({ opacityProperty: true, visibilityProperty: true });
      if (!visible) controller.fail(labels.markRemoved);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [controller, element, labels, mark]);
}

export function Watermark({ viewer, mark }: { viewer: Viewer | undefined; mark: string | null }) {
  const { config } = usePlayer();
  const element = useRef<HTMLDivElement>(null);
  useGuardedMark(element, mark);
  const { text, image, position, interval, size, color, background, opacity } = config.watermark;
  const place = usePlayerState((state) => (position === 'alternate' ? CORNERS[Math.floor(state.currentTime / Math.max(1, interval)) % CORNERS.length] : position));
  const own = config.watermark.enabled ? fillTemplate(text, viewer) : '';
  const content = mark ? [mark.includes(own) ? '' : own, mark].filter(Boolean).join(' ') : own;
  if (!content && !image) return null;
  return (
    <div ref={element} className="pp-watermark" data-position={place} style={{ color, opacity: Math.max(opacity, mark ? MIN_MARK_OPACITY : 0) / 100, '--pp-watermark-scale': size / 100 } as CSSProperties}>
      {config.watermark.enabled && image && <img src={image} alt="" />}
      {content && <span style={{ background }}>{content}</span>}
    </div>
  );
}

export function TimedOverlayView({ overlay }: { overlay: TimedOverlay }) {
  const { controller } = usePlayer();
  const from = parseTime(overlay.from ?? 0) ?? 0;
  const to = overlay.to === undefined ? Infinity : (parseTime(overlay.to) ?? Infinity);
  const visible = usePlayerState((state) => state.started && state.currentTime >= from && state.currentTime < to);
  if (!visible) return null;
  const href = safeHref(overlay.link);
  const content = (
    <>
      {overlay.image && <img src={overlay.image} alt={overlay.alt ?? ''} />}
      {overlay.text && <span>{overlay.text}</span>}
    </>
  );
  return (
    <div className="pp-overlay" data-position={overlay.position ?? 'top-left'}>
      {href
        ? <a href={href} target="_blank" rel="noopener" onClick={() => controller.emit('overlay-click', href)}>{content}</a>
        : content}
    </div>
  );
}
