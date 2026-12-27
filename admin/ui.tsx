import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { defaultPoster, fetchPoster, parseSource, type MediaItem } from '../src';
import { api, messageOf } from './api';
import { Icon } from './icons';

export function Notice({ children, tone = 'error' }: { children: ReactNode; tone?: 'error' | 'info' }) {
  return <p className="notice" data-tone={tone} role={tone === 'error' ? 'alert' : 'status'}>{children}</p>;
}

/** Loading state or error while there is no data yet. */
export function Pending({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  if (!error) return <p className="pending" role="status">Loading…</p>;
  return <div className="pending"><Notice>{error}</Notice><button type="button" onClick={onRetry}>Try again</button></div>;
}

export interface Group {
  title: string;
  content: ReactNode;
}

/** Groups of settings stacked below each other, with at most one open. */
export function Groups({ label, groups, active, onActive }: { label: string; groups: Group[]; active: string | null; onActive: (title: string | null) => void }) {
  const id = useId();
  const open = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  // A group above the new one closes, which can push the heading out of view.
  useEffect(() => {
    if (first.current) first.current = false;
    else open.current?.scrollIntoView({ block: 'nearest' });
  }, [active]);
  return (
    <section className="panel" aria-label={label}>
      {groups.map(({ title, content }, index) => {
        const isOpen = title === active;
        return (
          <div className="group" key={title} data-open={isOpen || undefined}>
            <h2 ref={isOpen ? open : undefined}><button type="button" aria-expanded={isOpen} aria-controls={isOpen ? `${id}-${index}` : undefined} onClick={() => onActive(isOpen ? null : title)}>{title}<Icon name="expand" /></button></h2>
            {isOpen && <div className="group-fields" id={`${id}-${index}`}>{content}</div>}
          </div>
        );
      })}
    </section>
  );
}

/** Header of an editor, with the save button always in view. */
export function EditorBar({ back, backLabel, title, dirty, busy, error, onSave, children }: SaveState & { back: string; backLabel: string; title: string; children?: ReactNode }) {
  return (
    <header className="editor-bar">
      <a className="back" href={back} aria-label={backLabel}><Icon name="back" /></a>
      <h1>{title}</h1>
      {children}
      <span className="save-state" role="status">{dirty ? 'Not saved yet' : 'All changes saved'}</span>
      <button type="button" className="primary" disabled={busy || !dirty} onClick={onSave}>{busy ? 'Saving' : 'Save'}</button>
      {error && <Notice>{error}</Notice>}
    </header>
  );
}

export function Status({ published }: { published: boolean }) {
  return <span className="status" data-on={published || undefined}>{published ? 'Published' : 'Draft'}</span>;
}

export function Text({ label, value, onChange, help, multiline, rows = 3, ...input }: {
  label: string; value: string; onChange: (value: string) => void; help?: string | undefined; multiline?: boolean | undefined; rows?: number;
  type?: string | undefined; placeholder?: string | undefined; required?: boolean;
}) {
  const id = useId();
  const shared = { id, value, 'aria-describedby': help ? `${id}-help` : undefined };
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {multiline
        ? <textarea {...shared} rows={rows} onChange={(event) => onChange(event.currentTarget.value)} />
        : <input {...shared} {...input} onChange={(event) => onChange(event.currentTarget.value)} />}
      {help && <small id={`${id}-help`}>{help}</small>}
    </div>
  );
}

/** A date in the browser's own time zone. Stored with the time zone, so it is the same moment for every viewer. */
export function DateTime({ label, value, onChange, help }: { label: string; value: string | undefined; onChange: (value: string | undefined) => void; help?: string | undefined }) {
  const time = value ? Date.parse(value) : NaN;
  const local = Number.isNaN(time) ? '' : new Date(time - new Date(time).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  return <Text label={label} type="datetime-local" value={local} help={help} onChange={(next) => onChange(next ? new Date(next).toISOString() : undefined)} />;
}

/** Days of the week as buttons; Monday is 1 and Sunday 7. */
export function Weekdays({ label, value, onChange }: { label: string; value: number[]; onChange: (value: number[]) => void }) {
  return (
    <fieldset className="choice">
      <legend>{label}</legend>
      <div>
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((name, index) => {
          const day = index + 1;
          return <label key={name}><input type="checkbox" checked={value.includes(day)} onChange={(event) => onChange(event.currentTarget.checked ? [...value, day].sort() : value.filter((item) => item !== day))} /><span>{name}</span></label>;
        })}
      </div>
    </fieldset>
  );
}

export function Toggle({ label, checked, onChange, help, disabled }: { label: string; checked: boolean; onChange: (checked: boolean) => void; help?: string | undefined; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="toggle">
      <label><input type="checkbox" role="switch" checked={checked} disabled={disabled} aria-describedby={help ? id : undefined} onChange={(event) => onChange(event.currentTarget.checked)} /><span>{label}</span></label>
      {help && <small id={id}>{help}</small>}
    </div>
  );
}

export function Range({ label, value, min, max, step = 1, unit, onChange }: {
  label: string; value: number; min: number; max: number; step?: number | undefined; unit: string; onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <div className="field range">
      <label htmlFor={id}>{label}</label><output htmlFor={id}>{value}{unit}</output>
      <input id={id} type="range" min={min} max={max} step={step} value={value} aria-valuetext={`${value}${unit}`} onChange={(event) => onChange(Number(event.currentTarget.value))} />
    </div>
  );
}

export function Choice({ label, value, options, onChange, draw }: {
  label: string; value: string; options: Record<string, string>; onChange: (value: string) => void; draw?: ((value: string) => ReactNode) | undefined;
}) {
  const id = useId();
  const entries = Object.entries(options);
  if (!draw && entries.length > 4) {
    return (
      <div className="field"><label htmlFor={id}>{label}</label>
        <select id={id} value={value} onChange={(event) => onChange(event.currentTarget.value)}>{entries.map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select>
      </div>
    );
  }
  return (
    <fieldset className="choice" data-drawn={draw ? true : undefined}>
      <legend>{label}</legend>
      <div>
        {entries.map(([key, text]) => (
          <label key={key}><input type="radio" name={id} checked={key === value} onChange={() => onChange(key)} />{draw && <span className="drawing" aria-hidden="true">{draw(key)}</span>}<span>{text}</span></label>
        ))}
      </div>
    </fieldset>
  );
}

const HEX = /^#[0-9a-f]{6}$/i;

/** Color picker with hex code. A color that may stay empty then follows the brand color or the skin. */
export function Color({ label, value, onChange, optional }: { label: string; value: string | undefined; onChange: (value: string | undefined) => void; optional?: boolean | undefined }) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div className="field color">
      <label htmlFor={id}>{label}</label>
      <div>
        <input type="color" aria-label={`Choose ${label}`} value={value && HEX.test(value) ? value : '#808080'} data-empty={value ? undefined : true} onChange={(event) => onChange(event.currentTarget.value)} />
        <input id={id} value={draft ?? value ?? ''} placeholder="Automatic" spellCheck={false} onBlur={() => setDraft(null)}
          onChange={(event) => {
            const text = event.currentTarget.value.trim();
            setDraft(text);
            if (HEX.test(text)) onChange(text);
            else if (text === '' && optional) onChange(undefined);
          }} />
        {optional && value && <button type="button" className="quiet" aria-label={`Set ${label} to automatic`} onClick={() => onChange(undefined)}>Remove</button>}
      </div>
    </div>
  );
}

export function Upload({ label, accept, onUploaded, prepare }: { label: string; accept: string; onUploaded: (url: string, file: File) => void; prepare?: (file: File) => Blob }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const upload = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      onUploaded(await api.uploadFile(prepare ? prepare(file) : file, file.name), file);
    } catch (cause) {
      setError(messageOf(cause));
    }
    setBusy(false);
  };
  return (
    <>
      <label className="upload" data-busy={busy || undefined}>{busy ? 'Uploading' : label}
        <input type="file" accept={accept} disabled={busy} onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) void upload(file);
        }} />
      </label>
      {error && <Notice>{error}</Notice>}
    </>
  );
}

export function ImageField({ label, value, onChange, help }: { label: string; value: string | undefined; onChange: (value: string | undefined) => void; help?: string | undefined }) {
  return (
    <div className="image-field">
      <Text label={label} value={value ?? ''} type="url" placeholder="https://… or choose a file" help={help} onChange={(text) => onChange(text.trim() || undefined)} />
      <div>
        {value && <img src={value} alt={`Chosen: ${label.toLowerCase()}`} />}
        <Upload label="Choose file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/svg+xml" onUploaded={onChange} />
        {value && <button type="button" className="quiet" onClick={() => onChange(undefined)}>Delete</button>}
      </div>
    </div>
  );
}

/** A link, or a pdf that you upload here. */
export function FileField({ label, value, onChange, help }: { label: string; value: string | undefined; onChange: (value: string | undefined) => void; help?: string | undefined }) {
  return (
    <div className="image-field">
      <Text label={label} value={value ?? ''} type="url" placeholder="https://… or choose a pdf" help={help} onChange={(text) => onChange(text.trim() || undefined)} />
      <div><Upload label="Choose pdf" accept="application/pdf" onUploaded={onChange} /></div>
    </div>
  );
}

/** Poster image of a video. Loom and Vimeo only provide it after a request. */
export function Thumb({ config, children }: { config: MediaItem; children?: ReactNode }) {
  const source = parseSource(config.src);
  const known = config.poster ?? defaultPoster(source);
  const [fetched, setFetched] = useState<string | null>(null);
  const key = known ? null : JSON.stringify(source);
  useEffect(() => {
    if (!key) return;
    const request = new AbortController();
    fetchPoster(JSON.parse(key) as typeof source, request.signal).then((url) => { if (!request.signal.aborted) setFetched(url); }, () => { /* Without an image the area stays plain. */ });
    return () => request.abort();
  }, [key]);
  const url = known ?? fetched;
  return <span className="thumb">{url && <img src={url.replace('maxresdefault', 'mqdefault')} alt="" loading="lazy" />}{children}</span>;
}

export function CopyCode({ label, code }: { label: string; code: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className="copy">
      <div><strong>{label}</strong><button type="button" className="quiet" onClick={() => void copy()}>{copied ? 'Copied' : 'Copy'}</button></div>
      <pre tabIndex={0}><code>{code}</code></pre>
    </div>
  );
}

interface SaveState {
  dirty: boolean;
  busy: boolean;
  error: string | null;
  onSave: () => void;
}

/** Save bar below a regular form. */
export function SaveBar({ dirty, busy, error, onSave }: SaveState) {
  return (
    <div className="savebar">
      {error && <Notice>{error}</Notice>}
      <div>
        <button type="button" className="primary" disabled={busy || !dirty} onClick={onSave}>{busy ? 'Saving' : 'Save'}</button>
        <span role="status">{dirty ? 'Not saved yet' : 'All changes saved'}</span>
      </div>
    </div>
  );
}
