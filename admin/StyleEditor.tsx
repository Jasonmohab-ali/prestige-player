import { useState } from 'react';
import { mergePresets, type PresetInput, type Skin } from '../src';
import { api, freeId, messageOf, playable, useLoad, type Media, type SavedStyle, type Settings } from './api';
import { go, useUnsavedGuard } from './route';
import { SettingsFields } from './SettingsFields';
import { SAMPLE, Stage } from './Stage';
import { styleSections, themes, WEBINAR_LOOK } from './style-settings';
import { Choice, EditorBar, Groups, Pending, Text, Toggle } from './ui';

const SKINS: Record<Skin, string> = { modern: 'Over the video', pill: 'Floating', stacked: 'Below the video', basic: 'Single line', business: 'Colored bar' };
/** Drawing of a player with the buttons in place. */
const drawSkin = (skin: string) => <span className="skin" data-skin={skin}><i /></span>;

/** Stands in for the texts of a real webinar. */
const SAMPLE_WEBINAR: PresetInput['webinar'] = {
  headline: 'The title of your webinar', text: 'What people will learn, in one or two sentences.', hostName: 'Name of the host', hostRole: 'What they do', bottomText: 'What you use the address for.',
};

const load = async (signal: AbortSignal) => {
  const [styles, settings, media] = await Promise.all([api.styles(signal), api.settings(signal), api.media(signal)]);
  return { styles, settings, media };
};

export function StyleEditorPage({ id }: { id: string }) {
  const { data, error, reload } = useLoad(load);
  if (!data) return <main className="page"><Pending error={error} onRetry={reload} /></main>;
  const theme = id.startsWith('new:') ? themes[id.slice('new:'.length)] : undefined;
  const saved = data.styles.find((style) => style.id === id);
  if (!theme && !saved) return <main className="page"><h1>This style no longer exists</h1><p><a href="#/styles">Go to your styles</a></p></main>;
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
  const [group, setGroup] = useState<string | null>('Basics');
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
    if (!name.trim()) throw new Error('Give the style a name.');
    const id = saved?.id ?? freeId(name, ['new', ...styles.map((style) => style.id)]);
    await api.saveStyle({ id, name, config });
    const wasDefault = settings.defaultStyle === id;
    if (isDefault !== wasDefault) await api.saveSettings({ ...settings, defaultStyle: isDefault ? id : null });
    setStored(JSON.stringify([name, config, isDefault]));
    if (!saved) go(`styles/${id}`);
  });
  const remove = () => {
    if (window.confirm(`Delete style "${name}"? You cannot undo this.`)) void run(async () => { await api.deleteStyle(saved!.id); setStored(JSON.stringify([name, config, isDefault])); go('styles'); });
  };
  const sample = media.find((item) => item.id === sampleId);

  return (
    <main className="editor">
      <EditorBar back="#/styles" backLabel="Back to your styles" title={saved ? name || 'Style' : 'New style'} dirty={dirty} busy={busy} error={error} onSave={() => void save()} />
      <div className="hall">
        <Stage key={`${sampleId}|${group === WEBINAR_LOOK}`} webinar={SAMPLE_WEBINAR} startView={group === WEBINAR_LOOK ? 'register' : 'player'} media={sample ? { ...playable(sample), options: {} } : SAMPLE} title={sample?.title ?? 'Sample video'} style={config} demoViewer />
        {media.length > 0 && (
          <label className="sample">Preview with <select value={sampleId} onChange={(event) => setSampleId(event.currentTarget.value)}>
            <option value="">a sample video</option>{media.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select></label>
        )}
      </div>
      <Groups label="Style settings" active={group} onActive={setGroup} groups={[
        { title: 'Basics', content: (
          <>
            <Text label="Name" value={name} onChange={setName} />
            <Toggle label="Default for all videos without their own style" checked={isDefault} onChange={setDefault} />
            <Choice label="Button placement" value={mergePresets(config).skin} options={SKINS} draw={drawSkin} onChange={(skin) => setConfig({ ...config, skin: skin as Skin })} />
            {saved && <button type="button" className="quiet danger" disabled={busy} onClick={remove}>Delete style</button>}
          </>
        ) },
        ...styleSections.map(({ title, settings: fields }) => ({ title, content: <SettingsFields settings={fields} config={config} onChange={setConfig} /> })),
      ]} />
    </main>
  );
}
