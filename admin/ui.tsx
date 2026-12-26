import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { defaultPoster, fetchPoster, parseSource, type MediaItem } from '../src';
import { api, messageOf, type Media } from './api';
import { Icon } from './icons';

export function Notice({ children, tone = 'error' }: { children: ReactNode; tone?: 'error' | 'info' }) {
  return <p className="notice" data-tone={tone} role={tone === 'error' ? 'alert' : 'status'}>{children}</p>;
}

/** Laadstand of foutmelding zolang er nog geen gegevens zijn. */
export function Pending({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  if (!error) return <p className="pending" role="status">Laden…</p>;
  return <div className="pending"><Notice>{error}</Notice><button type="button" onClick={onRetry}>Opnieuw proberen</button></div>;
}

export interface Tab {
  title: string;
  content: ReactNode;
}

/** Groepen instellingen naast elkaar, zodat er steeds één in beeld is. Pijltjes wisselen van groep. */
export function Tabs({ label, tabs }: { label: string; tabs: Tab[] }) {
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const onKeyDown = (event: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (active + step + tabs.length) % tabs.length;
    setActive(next);
    list.current?.querySelectorAll('button')[next]?.focus();
  };
  return (
    <>
      <div className="tabs" role="tablist" aria-label={label} ref={list} onKeyDown={onKeyDown}>
        {tabs.map(({ title }, index) => (
          <button key={title} type="button" role="tab" id={`${id}-${index}`} aria-selected={index === active} aria-controls={`${id}-panel`} tabIndex={index === active ? 0 : -1} onClick={() => setActive(index)}>{title}</button>
        ))}
      </div>
      <div className="panel" role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${active}`} key={active}>
        <h2>{tabs[active]!.title}</h2>
        {tabs[active]!.content}
      </div>
    </>
  );
}

/** Kop van een bewerkscherm, met de bewaarknop altijd in beeld. */
export function EditorBar({ back, backLabel, title, dirty, busy, error, onSave, children }: SaveState & { back: string; backLabel: string; title: string; children?: ReactNode }) {
  return (
    <header className="editor-bar">
      <a className="back" href={back} aria-label={backLabel}><Icon name="terug" /></a>
      <h1>{title}</h1>
      {children}
      <span className="save-state" role="status">{dirty ? 'Nog niet opgeslagen' : 'Alles is opgeslagen'}</span>
      <button type="button" className="primary" disabled={busy || !dirty} onClick={onSave}>{busy ? 'Bezig met opslaan' : 'Opslaan'}</button>
      {error && <Notice>{error}</Notice>}
    </header>
  );
}

export function Status({ media }: { media: Pick<Media, 'published'> }) {
  return <span className="status" data-on={media.published || undefined}>{media.published ? 'Gepubliceerd' : 'Concept'}</span>;
}

export function Text({ label, value, onChange, help, multiline, ...input }: {
  label: string; value: string; onChange: (value: string) => void; help?: string | undefined; multiline?: boolean | undefined;
  type?: string | undefined; placeholder?: string | undefined; required?: boolean;
}) {
  const id = useId();
  const shared = { id, value, 'aria-describedby': help ? `${id}-help` : undefined };
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {multiline
        ? <textarea {...shared} rows={3} onChange={(event) => onChange(event.currentTarget.value)} />
        : <input {...shared} {...input} onChange={(event) => onChange(event.currentTarget.value)} />}
      {help && <small id={`${id}-help`}>{help}</small>}
    </div>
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

/** Kleurkiezer met hexcode. Een kleur die leeg mag blijven, volgt dan de merkkleur of de skin. */
export function Color({ label, value, onChange, optional }: { label: string; value: string | undefined; onChange: (value: string | undefined) => void; optional?: boolean | undefined }) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div className="field color">
      <label htmlFor={id}>{label}</label>
      <div>
        <input type="color" aria-label={`${label} kiezen`} value={value && HEX.test(value) ? value : '#808080'} data-empty={value ? undefined : true} onChange={(event) => onChange(event.currentTarget.value)} />
        <input id={id} value={draft ?? value ?? ''} placeholder="Automatisch" spellCheck={false} onBlur={() => setDraft(null)}
          onChange={(event) => {
            const text = event.currentTarget.value.trim();
            setDraft(text);
            if (HEX.test(text)) onChange(text);
            else if (text === '' && optional) onChange(undefined);
          }} />
        {optional && value && <button type="button" className="quiet" aria-label={`${label} op automatisch zetten`} onClick={() => onChange(undefined)}>Wissen</button>}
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
      onUploaded(await api.uploadFile(prepare ? prepare(file) : file), file);
    } catch (cause) {
      setError(messageOf(cause));
    }
    setBusy(false);
  };
  return (
    <>
      <label className="upload" data-busy={busy || undefined}>{busy ? 'Bezig met uploaden' : label}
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
      <Text label={label} value={value ?? ''} type="url" placeholder="https://… of kies een bestand" help={help} onChange={(text) => onChange(text.trim() || undefined)} />
      <div>
        {value && <img src={value} alt={`Gekozen: ${label.toLowerCase()}`} />}
        <Upload label="Bestand kiezen" accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/svg+xml" onUploaded={onChange} />
        {value && <button type="button" className="quiet" onClick={() => onChange(undefined)}>Verwijderen</button>}
      </div>
    </div>
  );
}

/** Stilstaand beeld van een video. Loom en Vimeo geven dat pas na een verzoek. */
export function Thumb({ config, large, children }: { config: MediaItem; large?: boolean; children?: ReactNode }) {
  const source = parseSource(config.src);
  const known = config.poster ?? defaultPoster(source);
  const [fetched, setFetched] = useState<string | null>(null);
  const key = known ? null : JSON.stringify(source);
  useEffect(() => {
    if (!key) return;
    const request = new AbortController();
    fetchPoster(JSON.parse(key) as typeof source, request.signal).then((url) => { if (!request.signal.aborted) setFetched(url); }, () => { /* Zonder beeld blijft het vlak effen. */ });
    return () => request.abort();
  }, [key]);
  const url = known ?? fetched;
  return <span className="thumb">{url && <img src={large ? url : url.replace('maxresdefault', 'mqdefault')} alt="" loading="lazy" />}{children}</span>;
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
      <div><strong>{label}</strong><button type="button" className="quiet" onClick={() => void copy()}>{copied ? 'Gekopieerd' : 'Kopiëren'}</button></div>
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

/** Bewaarbalk onder een gewoon formulier. */
export function SaveBar({ dirty, busy, error, onSave }: SaveState) {
  return (
    <div className="savebar">
      {error && <Notice>{error}</Notice>}
      <div>
        <button type="button" className="primary" disabled={busy || !dirty} onClick={onSave}>{busy ? 'Bezig met opslaan' : 'Opslaan'}</button>
        <span role="status">{dirty ? 'Nog niet opgeslagen' : 'Alles is opgeslagen'}</span>
      </div>
    </div>
  );
}
