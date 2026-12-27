import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { broadcastPhase, fetchStatus, momentOf } from '../core/broadcast';
import { ownTimeZone } from '../core/schedule';
import { styleVariables } from '../core/style';
import type { BroadcastConfig, BroadcastState, BroadcastStatus, PresetConfig, Question, VideoSource, Viewer } from '../core/types';
import type { Labels } from './labels';
import { buttonStyle, safeHref } from './Overlays';
import { Countdown, momentText, ScreenFrame } from './Webinar';

export type OnQuestion = (question: Question) => Promise<void> | void;
export type GetBroadcast = () => Promise<BroadcastStatus>;
export type BroadcastPhase = BroadcastState | 'paused';

const SECOND = 1000;
const MIN_POLL = 3;
/** Long enough for a stream that dropped to be back, short enough that a viewer keeps waiting. */
const RETRY_DELAY = 4 * SECOND;
const MAX_TIMER = 2 ** 31 - 1;
const MAX_QUESTION = 1000;

interface Broadcasting {
  phase: BroadcastPhase;
  src: string | VideoSource | undefined;
  start: number | null;
  /** Goes up when the same stream has to be loaded again. */
  attempt: number;
  /** The player reports that the stream ended or broke. */
  onBroadcast: (what: 'ended' | 'error') => void;
}

/** Follows whether the broadcast is on air: by asking the status, or else by the planned start and the stream itself. */
export function useBroadcast(settings: BroadcastConfig, ownSrc: string | VideoSource | undefined, getBroadcast: GetBroadcast | undefined): Broadcasting {
  const remote = Boolean(getBroadcast ?? settings.statusUrl);
  const [status, setStatus] = useState<BroadcastStatus | null>(null);
  const [wasLive, setWasLive] = useState(false);
  const [ended, setEnded] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [check, setCheck] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const ask = useRef(getBroadcast);
  ask.current = getBroadcast;
  const retry = useRef<number | undefined>(undefined);
  const start = momentOf(status?.startsAt) ?? momentOf(settings.startsAt);
  const end = momentOf(settings.endsAt);

  useEffect(() => {
    if (!remote) return;
    const request = new AbortController();
    const run = () => {
      (ask.current ? ask.current() : fetchStatus(settings.statusUrl!, request.signal)).then(
        (answer) => { if (!request.signal.aborted) setStatus(answer); },
        // A status that fails once says nothing about the broadcast; the next check decides.
        (error: unknown) => { if (!request.signal.aborted) console.error('Prestige Player:', error); },
      );
    };
    run();
    const timer = window.setInterval(run, Math.max(MIN_POLL, settings.pollSeconds) * SECOND);
    const onVisible = () => { if (!document.hidden) run(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      request.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [remote, settings.statusUrl, settings.pollSeconds, check]);

  // The planned start and end pass without anything else happening.
  useEffect(() => {
    const next = [start, end].filter((moment): moment is number => moment !== null && moment > now).sort((a, b) => a - b)[0];
    if (next === undefined) return;
    const timer = window.setTimeout(() => setNow(Date.now()), Math.min(MAX_TIMER, next - now + 50));
    return () => window.clearTimeout(timer);
  }, [start, end, now]);

  useEffect(() => { if (status?.state === 'live') setWasLive(true); }, [status]);
  useEffect(() => () => window.clearTimeout(retry.current), []);

  const local: BroadcastStatus = { state: ended ? 'over' : start !== null && now < start ? 'waiting' : 'live' };
  const current = remote ? status : local;
  const phase = broadcastPhase(current, settings, wasLive || (!remote && ended), now);
  const src = current?.src ?? ownSrc;

  return {
    // Without a stream there is nothing to show yet, whatever the status says.
    phase: phase === 'live' && !src ? 'waiting' : phase,
    src,
    start,
    attempt,
    onBroadcast: (what) => {
      if (!remote && what === 'ended') return setEnded(true);
      if (remote) setCheck((count) => count + 1);
      window.clearTimeout(retry.current);
      retry.current = window.setTimeout(() => setAttempt((count) => count + 1), RETRY_DELAY);
    },
  };
}

interface FrameProps {
  config: PresetConfig;
  title: string;
  className: string | undefined;
  aspectRatio: string | undefined;
  children: ReactNode;
  below: ReactNode;
}

/** The player's outline while there is no stream to play. */
function Frame({ config, title, className, aspectRatio, children, below }: FrameProps) {
  return (
    <div className={['pp-slot', className].filter(Boolean).join(' ')}>
      <div className="pp" data-skin={config.skin} role="region" aria-label={title || config.broadcast.headline} style={styleVariables(config.style) as CSSProperties}>
        <div className="pp-stage" style={{ aspectRatio }}>{children}</div>
        {below}
      </div>
    </div>
  );
}

interface BroadcastScreenProps extends Omit<FrameProps, 'children'> {
  phase: Exclude<BroadcastPhase, 'live'>;
  start: number | null;
  labels: Labels;
}

/** What stands in the video's place before, between and after the broadcast. */
export function BroadcastScreen({ phase, start, labels, ...frame }: BroadcastScreenProps) {
  const { config, title } = frame;
  const settings = config.broadcast;
  const [now, setNow] = useState(() => Date.now());
  const counting = phase === 'waiting' && start !== null && start > now;
  useEffect(() => {
    if (!counting) return;
    const timer = window.setInterval(() => setNow(Date.now()), SECOND);
    return () => window.clearInterval(timer);
  }, [counting]);

  if (phase === 'over') {
    const replay = safeHref(settings.replayLink);
    return (
      <Frame {...frame}>
        <ScreenFrame config={config} heading={settings.overHeadline}>
          {settings.overText && <p className="pp-moment">{settings.overText}</p>}
          {replay && <a className="pp-cta" href={replay} style={buttonStyle(config.webinar.buttonColor, config.webinar.buttonTextColor, config.webinar.radius)}>{settings.replayText}</a>}
        </ScreenFrame>
      </Frame>
    );
  }
  return (
    <Frame {...frame}>
      <ScreenFrame config={config} heading={title || settings.headline}>
        {title && <p className="pp-moment">{settings.headline}</p>}
        {counting && <p className="pp-moment">{labels.startsOn} {momentText(start, labels, ownTimeZone())}</p>}
        {counting && <Countdown left={Math.ceil((start - now) / SECOND)} timer={config.webinar.timer} labels={labels} />}
        <p className="pp-small" role="status">{phase === 'paused' ? settings.pausedText : settings.waitingText}</p>
      </ScreenFrame>
    </Frame>
  );
}

/** Sends a question to an address, for whoever has no function of their own for it. */
export const postQuestion = (url: string): OnQuestion => async (question) => {
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(question) });
  if (!response.ok) throw new Error(`The question address returned ${response.status}.`);
};

interface QuestionFormProps {
  settings: BroadcastConfig;
  labels: Labels;
  viewer: Viewer | undefined;
  videoId: string;
  /** Start of the broadcast, to store the moment of the question with it. */
  start: number | null;
  /** The text lives with the caller, so it survives the change from waiting to picture. */
  draft: string;
  onDraft: (text: string) => void;
  onQuestion: OnQuestion | undefined;
  onSent: () => void;
}

/** Lets a viewer send a question to the host. It is not a chat: nobody else sees it. */
export function QuestionForm({ settings, labels, viewer, videoId, start, draft, onDraft, onQuestion, onSent }: QuestionFormProps) {
  const id = useId();
  const [name, setName] = useState(viewer?.name ?? '');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'empty' | 'failed'>('idle');
  const send = onQuestion ?? (settings.questionsUrl ? postQuestion(settings.questionsUrl) : undefined);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const question = draft.trim();
    if (!question) return setState('empty');
    // People do not see this field; whatever fills it in is not a person.
    const trap = new FormData(event.currentTarget).get('website');
    setState('sending');
    try {
      if (!send) throw new Error('Set onQuestion or questionsUrl to receive questions.');
      if (!trap) {
        const at = start !== null && Date.now() >= start ? Math.round((Date.now() - start) / SECOND) : undefined;
        await send({
          question, videoId, page: window.location.href,
          ...(name.trim() && { name: name.trim() }), ...(viewer?.email && { email: viewer.email }), ...(at !== undefined && { at }),
        });
      }
      onDraft('');
      setState('sent');
      onSent();
    } catch (cause) {
      console.error('Prestige Player:', cause);
      setState('failed');
    }
  };
  const message = { idle: null, sending: null, sent: settings.questionsThanks, empty: labels.questionEmpty, failed: labels.emailFailed }[state];
  const wrong = state === 'empty' || state === 'failed';

  return (
    <form className="pp-ask" noValidate aria-labelledby={`${id}-title`} onSubmit={(event) => void submit(event)}>
      <p className="pp-ask-title" id={`${id}-title`}>{settings.questionsHeadline}</p>
      {settings.questionsText && <p className="pp-small">{settings.questionsText}</p>}
      {settings.askName && !viewer?.name && (
        <>
          <label className="pp-field-label" htmlFor={`${id}-name`}>{labels.name}</label>
          <input id={`${id}-name`} type="text" autoComplete="name" maxLength={120} value={name} onChange={(event) => setName(event.currentTarget.value)} />
        </>
      )}
      <label className="pp-field-label" htmlFor={`${id}-question`}>{labels.question}</label>
      <textarea id={`${id}-question`} rows={3} maxLength={MAX_QUESTION} value={draft} aria-invalid={state === 'empty'} aria-describedby={message ? `${id}-message` : undefined}
        onChange={(event) => { onDraft(event.currentTarget.value); if (state !== 'sending') setState('idle'); }} />
      <input className="pp-trap" type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      <button type="submit" className="pp-cta" disabled={state === 'sending'}>{state === 'sending' ? labels.sending : settings.questionsButton}</button>
      {message && <p className="pp-ask-message" id={`${id}-message`} role={wrong ? 'alert' : 'status'} data-wrong={wrong || undefined}>{message}</p>}
    </form>
  );
}
