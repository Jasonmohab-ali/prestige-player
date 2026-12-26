import { useState } from 'react';
import { mergePresets, type PresetInput, type Skin } from '../src';
import { api, freeId, messageOf, playable, useLoad, type Media, type SavedStyle, type Settings } from './api';
import { go, useUnsavedGuard } from './route';
import { SettingsFields } from './SettingsFields';
import { SAMPLE, Stage } from './Stage';
import { styleSections, themes } from './style-settings';
import { Choice, EditorBar, Groups, Pending, Text, Toggle } from './ui';

const SKINS: Record<Skin, string> = { modern: 'Over de video', pill: 'Zwevend', stacked: 'Onder de video', basic: 'Eén regel', business: 'Gekleurde balk' };
/** Tekening van een speler met de knoppen op hun plek. */
const drawSkin = (skin: string) => <span className="skin" data-skin={skin}><i /></span>;

const load = async (signal: AbortSignal) => {
  const [styles, settings, media] = await Promise.all([api.styles(signal), api.settings(signal), api.media(signal)]);
  return { styles, settings, media };
};

export function StyleEditorPage({ id }: { id: string }) {
  const { data, error, reload } = useLoad(load);
  if (!data) return <main className="page"><Pending error={error} onRetry={reload} /></main>;
  const theme = id.startsWith('nieuw:') ? themes[id.slice(6)] : undefined;
  const saved = data.styles.find((style) => style.id === id);
  if (!theme && !saved) return <main className="page"><h1>Deze stijl bestaat niet meer</h1><p><a href="#/stijlen">Naar je stijlen</a></p></main>;
  return <StyleEditor saved={saved} start={saved ?? theme!} styles={data.styles} settings={data.settings} media={data.media} />;
}

interface StyleEditorProps {
  saved: SavedStyle | undefined;
  start: { name: string; config: PresetInput };
  styles: SavedStyle[];
  settings: Settings;
  media: Media[];
}

function StyleEditor({ saved, start, styles, settings, media }: StyleEditorProps) {
  const [name, setName] = useState(start.name);
  const [config, setConfig] = useState(start.config);
  const [isDefault, setDefault] = useState(saved ? settings.defaultStyle === saved.id : styles.length === 0);
  const [sampleId, setSampleId] = useState('');
  const [stored, setStored] = useState(() => (saved ? JSON.stringify([start.name, start.config, isDefault]) : ''));
  const [group, setGroup] = useState<string | null>('Basis');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = JSON.stringify([name, config, isDefault]) !== stored;
  useUnsavedGuard(dirty);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (cause) {
      setError(messageOf(cause));
    }
    setBusy(false);
  };
  const save = () => run(async () => {
    if (!name.trim()) throw new Error('Geef de stijl een naam.');
    const id = saved?.id ?? freeId(name, ['nieuw', ...styles.map((style) => style.id)]);
    await api.saveStyle({ id, name, config });
    const wasDefault = settings.defaultStyle === id;
    if (isDefault !== wasDefault) await api.saveSettings({ sites: settings.sites, defaultStyle: isDefault ? id : null });
    setStored(JSON.stringify([name, config, isDefault]));
    if (!saved) go(`stijlen/${id}`);
  });
  const remove = () => {
    if (window.confirm(`Stijl "${name}" verwijderen? Dit kun je niet terugdraaien.`)) void run(async () => { await api.deleteStyle(saved!.id); setStored(JSON.stringify([name, config, isDefault])); go('stijlen'); });
  };
  const sample = media.find((item) => item.id === sampleId);

  return (
    <main className="editor">
      <EditorBar back="#/stijlen" backLabel="Terug naar je stijlen" title={saved ? name || 'Stijl' : 'Nieuwe stijl'} dirty={dirty} busy={busy} error={error} onSave={() => void save()} />
      <div className="hall">
        <Stage key={sampleId} media={sample ? { ...playable(sample), options: {} } : SAMPLE} title={sample?.title ?? 'Voorbeeldvideo'} style={config} demoViewer />
        {media.length > 0 && (
          <label className="sample">Voorbeeld met <select value={sampleId} onChange={(event) => setSampleId(event.currentTarget.value)}>
            <option value="">een testvideo</option>{media.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select></label>
        )}
      </div>
      <Groups label="Instellingen van de stijl" active={group} onActive={setGroup} groups={[
        { title: 'Basis', content: (
          <>
            <Text label="Naam" value={name} onChange={setName} />
            <Toggle label="Standaard voor alle video's zonder eigen stijl" checked={isDefault} onChange={setDefault} />
            <Choice label="Plaats van de knoppen" value={mergePresets(config).skin} options={SKINS} draw={drawSkin} onChange={(skin) => setConfig({ ...config, skin: skin as Skin })} />
            {saved && <button type="button" className="quiet danger" disabled={busy} onClick={remove}>Stijl verwijderen</button>}
          </>
        ) },
        ...styleSections.map(({ title, settings: fields }) => ({ title, content: <SettingsFields settings={fields} config={config} onChange={setConfig} /> })),
      ]} />
    </main>
  );
}
