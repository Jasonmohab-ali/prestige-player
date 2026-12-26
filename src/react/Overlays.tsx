import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent, type RefObject } from 'react';
import { rememberEmailGiven } from '../core/storage';
import { parseTime, percentOf } from '../core/time';
import { fillTemplate } from '../core/watermark';
import type { TimedOverlay, Viewer } from '../core/types';
import { usePlayer, usePlayerState } from './context';
import { ReplayIcon } from './icons';

export const EMAIL_INTERRUPT = 'email';
export const CTA_INTERRUPT = 'cta';
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Only lets regular links through, so no javascript: addresses from a database. */
export function safeHref(link: string | undefined): string | undefined {
  return link && /^(https?:|mailto:|tel:|\/|#|\.)/i.test(link.trim()) ? link.trim() : undefined;
}

const buttonStyle = (color?: string, text?: string, radius?: number): CSSProperties => ({
  ...(color && { background: color }), ...(text && { color: text }), ...(radius !== undefined && { borderRadius: radius }),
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

export function EmailCapture({ onEmail }: { onEmail: ((email: string, videoId: string) => Promise<void> | void) | undefined }) {
  const { controller, config, labels } = usePlayer();
  const settings = config.emailCapture;
  const [status, setStatus] = useState<'idle' | 'sending'>('idle');
  const [error, setError] = useState<string | null>(null);
  const id = useId();

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get('email') ?? '').trim();
    if (!EMAIL_PATTERN.test(email)) {
      setError(labels.invalidEmail);
      return;
    }
    setStatus('sending');
    setError(null);
    try {
      if (!onEmail) throw new Error('Set onEmail to receive email addresses.');
      await onEmail(email, controller.videoId);
      rememberEmailGiven();
      controller.identify(email);
      controller.emit('email', email);
      controller.resolveInterrupt(EMAIL_INTERRUPT);
    } catch (cause) {
      console.error('Prestige Player:', cause);
      setError(labels.emailFailed);
      setStatus('idle');
    }
  };

  return (
    <form className="pp-modal" noValidate aria-labelledby={`${id}-title`} onSubmit={(event) => void submit(event)}>
      <p className="pp-headline" id={`${id}-title`}>{settings.headline}</p>
      <div className="pp-field">
        <label className="pp-sr" htmlFor={`${id}-email`}>{labels.email}</label>
        <input id={`${id}-email`} name="email" type="email" autoComplete="email" placeholder={labels.email} autoFocus
          aria-invalid={error !== null} aria-describedby={error ? `${id}-error` : undefined} style={{ borderRadius: settings.radius }} />
        <button type="submit" className="pp-cta" disabled={status === 'sending'} style={buttonStyle(settings.buttonColor, settings.buttonTextColor, settings.radius)}>
          {status === 'sending' ? labels.sending : settings.buttonText}
        </button>
      </div>
      {error && <p className="pp-error" id={`${id}-error`} role="alert">{error}</p>}
      {settings.bottomText && <p className="pp-small">{settings.bottomText}</p>}
      {settings.allowSkip && (
        <button type="button" className="pp-link" onClick={() => { controller.emit('email-skip'); controller.resolveInterrupt(EMAIL_INTERRUPT); }}>{labels.skip}</button>
      )}
    </form>
  );
}

export function CallToAction() {
  const { controller, config, labels } = usePlayer();
  const settings = config.callToAction;
  const ended = usePlayerState((state) => state.ended);
  const href = safeHref(settings.link);
  useEffect(() => controller.emit('cta-show'), [controller]);

  return (
    <div className="pp-modal" role="group" aria-label={settings.headline} style={{ '--pp-shade': `${settings.backgroundOpacity}%` } as CSSProperties}>
      <p className="pp-headline">{settings.headline}</p>
      {settings.bottomText && <p className="pp-small">{settings.bottomText}</p>}
      {settings.showButton && href && (
        <a className="pp-cta" href={href} {...(settings.openInNewTab && { target: '_blank', rel: 'noopener' })}
          style={buttonStyle(settings.buttonColor, settings.buttonTextColor, settings.buttonRadius)}
          onClick={() => controller.emit('cta-click', href)}>{settings.buttonText}</a>
      )}
      {ended
        ? settings.showRewatch && <button type="button" className="pp-link" onClick={() => controller.replay()}><ReplayIcon />{labels.replay}</button>
        : <button type="button" className="pp-link" onClick={() => controller.resolveInterrupt(CTA_INTERRUPT)}>{labels.continue}</button>}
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
