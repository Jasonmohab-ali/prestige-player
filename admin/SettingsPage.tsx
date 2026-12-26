import { useState } from 'react';
import { api, messageOf, useLoad, type SavedStyle, type Settings } from './api';
import { useUnsavedGuard } from './route';
import { Pending, SaveBar, Text } from './ui';

const load = async (signal: AbortSignal) => {
  const [settings, styles] = await Promise.all([api.settings(signal), api.styles(signal)]);
  return { settings, styles };
};

export function SettingsPage() {
  const { data, error, reload } = useLoad(load);
  return <main className="page narrow"><h1>Instellingen</h1>{data ? <Form {...data} /> : <Pending error={error} onRetry={reload} />}</main>;
}

function Form({ settings, styles }: { settings: Settings; styles: SavedStyle[] }) {
  const [saved, setSaved] = useState(settings);
  const [sites, setSites] = useState(settings.sites.join('\n'));
  const [defaultStyle, setDefaultStyle] = useState(settings.defaultStyle ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = sites !== saved.sites.join('\n') || defaultStyle !== (saved.defaultStyle ?? '');
  useUnsavedGuard(dirty);
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const next = await api.saveSettings({ sites: sites.split('\n').map((site) => site.trim()).filter(Boolean), defaultStyle: defaultStyle || null });
      setSaved(next);
      setSites(next.sites.join('\n'));
    } catch (cause) {
      setError(messageOf(cause));
    }
    setBusy(false);
  };
  return (
    <div className="stack">
      <Text label="Websites die de speler mogen gebruiken" value={sites} multiline onChange={setSites} help="Eén adres per regel, bijvoorbeeld https://jouwdomein.nl. Met en zonder www zijn twee adressen. Voor het iframe is dit alleen nodig bij video's met kopieerslot." />
      <div className="field"><label htmlFor="default-style">Standaardstijl</label>
        <select id="default-style" value={defaultStyle} onChange={(event) => setDefaultStyle(event.currentTarget.value)}><option value="">Geen</option>{styles.map((style) => <option key={style.id} value={style.id}>{style.name}</option>)}</select>
      </div>
      <h2>Koppelingen</h2>
      <dl className="connections">
        <div><dt>Cloudflare Stream</dt><dd>{saved.connections.stream ? 'Aan: uploaden, op slot zetten en ondertitels maken' : "Uit: video's kunnen niet op slot"}</dd></div>
        <div><dt>Mailprogramma</dt><dd>{saved.connections.emailWebhook ? 'Aan: nieuwe adressen worden doorgestuurd' : 'Uit: adressen staan alleen hier'}</dd></div>
      </dl>
      <p className="hint">Koppelingen en het wachtwoord stel je in bij Cloudflare. De stappen staan in de handleiding.</p>
      <SaveBar dirty={dirty} busy={busy} error={error} onSave={() => void save()} />
    </div>
  );
}
