import { useState } from 'react';
import type { Language, PresetConfig } from '../src';
import { MAIL_KINDS, mergeMails, renderMail, type MailInput, type MailKind } from '../server/mail-text';
import { api, messageOf, useLoad, type MailCount } from './api';
import { Notice, Range, Text, Toggle } from './ui';

const NAMES: Record<MailKind, { label: string; help: string }> = {
  confirm: { label: 'Confirmation', help: 'Right after registering.' },
  remind: { label: 'Reminder', help: 'Skipped for people who register shortly before the start and already get the confirmation.' },
  follow: { label: 'Afterwards', help: 'Goes to everybody who registered, also to people who did not watch.' },
};
const PLACEHOLDERS = 'May contain {name}, {title}, {time}, {link} and {giveaway}. On a line of their own, {link} and {giveaway} become a button. {time} is in the time zone of the viewer.';

interface MailFieldsProps {
  id: string;
  title: string;
  language: Language;
  mails: MailInput | undefined;
  preset: PresetConfig;
  /** What stands in the way of sending, if anything. */
  blocked: 'connection' | 'sender' | null;
  /** The test uses the saved texts. */
  dirty: boolean;
  onChange: (mails: MailInput) => void;
}

/** Emails around a webinar: texts, moment, preview and a test to yourself. */
export function MailFields({ id, title, language, mails: input, preset, blocked, dirty, onChange }: MailFieldsProps) {
  const [load] = useState(() => (signal: AbortSignal) => api.mails(id, signal));
  const counts = useLoad(load).data ?? [];
  const mails = mergeMails(language, input);
  const { webinar, giveaway, style } = preset;
  const set = (kind: MailKind, changes: object) => onChange({ ...input, [kind]: { ...input?.[kind], ...changes } });
  const preview = (kind: MailKind) => renderMail({
    language, subject: mails[kind].subject, text: mails[kind].text, title, name: 'Alex', start: webinar.startsAt ? Date.parse(webinar.startsAt) : webinar.schedule === 'choice' ? Date.now() + 86_400_000 : null,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, link: `${window.location.origin}/v/${id}`, giveaway: giveaway.enabled && giveaway.link ? { headline: giveaway.headline, buttonText: giveaway.buttonText, link: giveaway.link } : null,
    stop: `${window.location.origin}/stop/`, buttonColor: webinar.buttonColor ?? style.brandColor ?? '#000000', logo: webinar.logo ?? style.logo ?? null,
  });
  return (
    <>
      {blocked === 'connection' && <Notice tone="info">Nothing is sent yet: connect Cloudflare Email Service first. The guide explains how. You can already write the emails.</Notice>}
      {blocked === 'sender' && <Notice tone="info">Nothing is sent yet: fill in the sender under <a href="#/settings">Settings</a>.</Notice>}
      {MAIL_KINDS.map((kind) => (
        <div className="mail" key={kind}>
          <Toggle label={NAMES[kind].label} checked={mails[kind].enabled} help={NAMES[kind].help} onChange={(enabled) => set(kind, { enabled })} />
          {mails[kind].enabled && (
            <>
              {kind === 'remind' && <Range label="Before the start" value={mails.remind.minutes} min={10} max={1440} step={10} unit=" min" onChange={(minutes) => set(kind, { minutes })} />}
              {kind === 'follow' && <Range label="After the start" value={mails.follow.hours} min={1} max={72} unit=" h" onChange={(hours) => set(kind, { hours })} />}
              <Text label="Subject" value={mails[kind].subject} onChange={(subject) => set(kind, { subject })} />
              <Text label="Text" value={mails[kind].text} multiline rows={9} help={PLACEHOLDERS} onChange={(text) => set(kind, { text })} />
              <details><summary>Preview</summary><iframe title={`Preview of ${NAMES[kind].label.toLowerCase()}`} sandbox="" srcDoc={preview(kind).html} /></details>
              <Sent counts={counts.filter((item) => item.kind === kind)} />
            </>
          )}
        </div>
      ))}
      {!blocked && MAIL_KINDS.some((kind) => mails[kind].enabled) && <TestMail id={id} kinds={MAIL_KINDS.filter((kind) => mails[kind].enabled)} dirty={dirty} />}
    </>
  );
}

function Sent({ counts }: { counts: MailCount[] }) {
  if (counts.length === 0) return null;
  const words = { sent: 'sent', failed: 'not sent', retry: 'will be tried again' };
  return <p className="hint">{counts.map(({ status, error, count }) => `${count} ${words[status]}${error ? ` (${error})` : ''}`).join(', ')}</p>;
}

function TestMail({ id, kinds, dirty }: { id: string; kinds: MailKind[]; dirty: boolean }) {
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ text: string; tone: 'info' | 'error' } | null>(null);
  const send = async (kind: MailKind) => {
    setBusy(true);
    setStatus(null);
    try {
      await api.testMail(id, kind, to.trim());
      setStatus({ text: `Sent to ${to.trim()}. Also look in the spam folder.`, tone: 'info' });
    } catch (cause) {
      setStatus({ text: messageOf(cause), tone: 'error' });
    }
    setBusy(false);
  };
  return (
    <div className="mail">
      <Text label="Send a test to" type="email" value={to} help={dirty ? 'Save first: the test uses the saved texts.' : 'The links in a test do not register anybody.'} onChange={setTo} />
      <div className="row">{kinds.map((kind) => <button key={kind} type="button" disabled={busy || dirty || !to.includes('@')} onClick={() => void send(kind)}>{NAMES[kind].label}</button>)}</div>
      {status && <Notice tone={status.tone}>{status.text}</Notice>}
    </div>
  );
}
