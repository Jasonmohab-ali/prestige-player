import { useState } from 'react';
import { Playlist } from '../src';
import { api, freeId, messageOf, playable, useLoad, type Media, type SavedPlaylist, type SavedStyle, type Settings } from './api';
import { EmbedCode } from './EmbedCode';
import { Icon } from './icons';
import { go, useUnsavedGuard } from './route';
import { EditorBar, Groups, Pending, Range, Status, Text, Thumb, Toggle } from './ui';

const load = async (signal: AbortSignal) => {
  const [playlists, media, styles, settings] = await Promise.all([api.playlists(signal), api.media(signal), api.styles(signal), api.settings(signal)]);
  return { playlists, media, styles, settings };
};
const EMPTY: SavedPlaylist['config'] = { items: [], autoAdvance: true, countdown: 5 };

export function PlaylistEditorPage({ id }: { id: string }) {
  const { data, error, reload } = useLoad(load);
  if (!data) return <main className="page"><Pending error={error} onRetry={reload} /></main>;
  const { playlists, ...rest } = data;
  const saved = playlists.find((item) => item.id === id) ?? null;
  if (!saved && id !== 'new') return <main className="page"><h1>This playlist no longer exists</h1><p><a href="#/playlists">Go to your playlists</a></p></main>;
  return <PlaylistEditor saved={saved} taken={playlists.map((item) => item.id)} {...rest} />;
}

function PlaylistEditor({ saved, taken, media, styles, settings }: { saved: SavedPlaylist | null; taken: string[]; media: Media[]; styles: SavedStyle[]; settings: Settings }) {
  const [title, setTitle] = useState(saved?.title ?? '');
  const [published, setPublished] = useState(saved?.published ?? false);
  const [config, setConfig] = useState(saved?.config ?? EMPTY);
  const [group, setGroup] = useState<string | null>('Playlist');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const snapshot = JSON.stringify({ title, published, config });
  const [stored, setStored] = useState(snapshot);
  const dirty = snapshot !== stored;
  useUnsavedGuard(dirty);

  const known = new Map(media.map((item) => [item.id, item]));
  const chosen = config.items.flatMap((id) => known.get(id) ?? []);
  const rest = media.filter((item) => !config.items.includes(item.id));
  const setItems = (items: string[]) => setConfig({ ...config, items });
  const move = (id: string, step: -1 | 1) => {
    const items = chosen.map((item) => item.id);
    const from = items.indexOf(id);
    items.splice(from, 1);
    items.splice(from + step, 0, id);
    setItems(items);
  };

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
    const id = saved?.id ?? freeId(title, ['new', ...taken]);
    await api.savePlaylist({ id, title, published, config });
    setStored(snapshot);
    if (!saved) go(`playlists/${id}`);
  });
  const remove = () => {
    if (saved && window.confirm(`Delete "${title}"? The videos in it stay.`)) {
      void run(async () => { await api.deletePlaylist(saved.id); setStored(snapshot); go('playlists'); });
    }
  };
  const styleOf = ({ preset }: Media['config']) => styles.find((item) => item.id === (preset ?? settings.defaultStyle))?.config ?? preset;
  const preview = chosen.map((item) => {
    const style = styleOf(item.config);
    return { ...playable(item), id: item.id, title: item.title, ...(style !== undefined && { preset: style }), autoplay: false, onEmail: () => undefined };
  });

  return (
    <main className="editor">
      <EditorBar back="#/playlists" backLabel="Back to your playlists" title={title || 'New playlist'} dirty={dirty} busy={busy} error={error} onSave={() => void save()}><Status published={published} /></EditorBar>
      <div className="hall">
        {preview.length === 0
          ? <div className="empty"><h2>Nothing in this playlist yet</h2><p>Add videos on the right. They play in the order of the list.</p></div>
          : <section aria-label="Preview"><Playlist key={config.items.join()} items={preview} heading={title} language={settings.language} autoAdvance={config.autoAdvance} transitionDuration={config.countdown} /></section>}
      </div>
      <Groups label="Playlist settings" active={group} onActive={setGroup} groups={[
        { title: 'Playlist', content: (
          <>
            <Toggle label="Published" checked={published} onChange={setPublished} help={published ? undefined : 'Only you can see this playlist while you are signed in.'} />
            <Text label="Title" value={title} onChange={setTitle} />
            {chosen.length > 0 && (
              <ol className="order" aria-label="Videos in this playlist">
                {chosen.map((item, index) => (
                  <li key={item.id}>
                    <Thumb config={playable(item)} />
                    <span><a href={`#/videos/${item.id}`}>{item.title}</a>{!item.published && <small>Draft: visitors do not see this one</small>}</span>
                    <span className="order-moves">
                      <button type="button" className="quiet" disabled={index === 0} aria-label={`Move ${item.title} up`} onClick={() => move(item.id, -1)}><Icon name="up" /></button>
                      <button type="button" className="quiet" disabled={index === chosen.length - 1} aria-label={`Move ${item.title} down`} onClick={() => move(item.id, 1)}><Icon name="expand" /></button>
                      <button type="button" className="quiet" aria-label={`Remove ${item.title}`} onClick={() => setItems(config.items.filter((id) => id !== item.id))}>Remove</button>
                    </span>
                  </li>
                ))}
              </ol>
            )}
            {rest.length > 0
              ? (
                <div className="field"><label htmlFor="add">Add video</label>
                  <select id="add" value="" onChange={(event) => setItems([...config.items, event.currentTarget.value])}>
                    <option value="" disabled>Choose a video</option>{rest.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
                  </select>
                </div>
              )
              : <small>{media.length === 0 ? <>You have no videos yet. <a href="#/videos/new">Add your first video</a></> : 'All your videos are in this playlist.'}</small>}
            {saved && <button type="button" className="quiet danger" disabled={busy} onClick={remove}>Delete playlist</button>}
          </>
        ) },
        { title: 'Playing', content: (
          <>
            <Toggle label="Continue with the next video" checked={config.autoAdvance} onChange={(autoAdvance) => setConfig({ ...config, autoAdvance })} />
            {config.autoAdvance && <Range label="Countdown to the next video" value={config.countdown} min={0} max={30} unit=" s" onChange={(countdown) => setConfig({ ...config, countdown })} />}
          </>
        ) },
        ...(saved ? [{ title: 'Embed', content: (
          <EmbedCode kind="playlist" id={saved.id} title={saved.title} published={published} locked={chosen.some((item) => item.protected)} hasSites={settings.sites.length > 0} size="height:640px" />
        ) }] : []),
      ]} />
    </main>
  );
}
