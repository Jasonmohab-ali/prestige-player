import { useState } from 'react';
import { builtInPresets, formatTime, mergePresets, parseSource, parseTime, type CaptionTrack, type Chapter, type MediaItem, type OverlayPosition, type PlayerController, type TimedOverlay } from '../src';
import { api, messageOf, playable, useLoad, type Media, type SavedStyle, type Settings } from './api';
import { go, useUnsavedGuard } from './route';
import { setting, SettingsFields, type Setting } from './SettingsFields';
import { jumpTo, Stage } from './Stage';
import { Timeline } from './Timeline';
import { Choice, CopyCode, EditorBar, Groups, ImageField, Notice, Pending, Range, Status, Text, Toggle, Upload } from './ui';

const load = async (signal: AbortSignal) => {
  const [media, styles, settings] = await Promise.all([api.media(signal), api.styles(signal), api.settings(signal)]);
  return { media, styles, settings };
};
const moment = { kind: 'range', min: 0, max: 100, unit: '%' } as const;
const color = { kind: 'color', optional: true } as const;
const link = { kind: 'text', type: 'url', placeholder: 'https://…' } as const;
const rounding = { kind: 'range', min: 0, max: 40, unit: 'px' } as const;

const emailSettings: Setting[] = [
  setting('emailCapture', 'enabled', 'E-mailadres vragen', { kind: 'toggle' }, { help: 'Adressen komen binnen onder E-mailadressen.' }),
  ...[
    setting('emailCapture', 'at', 'Moment in de video', moment),
    setting('emailCapture', 'headline', 'Kop', { kind: 'text' }),
    setting('emailCapture', 'bottomText', 'Tekst eronder', { kind: 'text', multiline: true }),
    setting('emailCapture', 'buttonText', 'Tekst op de knop', { kind: 'text' }),
    setting('emailCapture', 'buttonColor', 'Kleur van de knop', color),
    setting('emailCapture', 'radius', 'Ronding', rounding),
    setting('emailCapture', 'allowSkip', 'Kijker mag overslaan', { kind: 'toggle' }),
  ].map((item): Setting => ({ ...item, when: ({ emailCapture }) => emailCapture.enabled })),
];
const offerSettings: Setting[] = [
  setting('callToAction', 'enabled', 'Aanbod tonen', { kind: 'toggle' }),
  ...[
    setting('callToAction', 'at', 'Moment in de video', moment),
    setting('callToAction', 'headline', 'Kop', { kind: 'text' }),
    setting('callToAction', 'bottomText', 'Tekst eronder', { kind: 'text', multiline: true }),
    setting('callToAction', 'buttonText', 'Tekst op de knop', { kind: 'text' }),
    setting('callToAction', 'link', 'Link', link, { help: 'Zonder link verschijnt er geen knop.' }),
    setting('callToAction', 'openInNewTab', 'Openen in een nieuw tabblad', { kind: 'toggle' }),
    setting('callToAction', 'buttonColor', 'Kleur van de knop', color),
    setting('callToAction', 'buttonRadius', 'Ronding van de knop', rounding),
    setting('callToAction', 'backgroundOpacity', 'Donkere laag', { ...moment, step: 5 }),
    setting('callToAction', 'showRewatch', 'Knop om opnieuw te kijken', { kind: 'toggle' }),
  ].map((item): Setting => ({ ...item, when: ({ callToAction }) => callToAction.enabled })),
];
const barSettings: Setting[] = [
  setting('actionBar', 'enabled', 'Balk onder de video tonen', { kind: 'toggle' }),
  ...[
    setting('actionBar', 'at', 'Verschijnt vanaf', moment),
    setting('actionBar', 'text', 'Tekst', { kind: 'text' }),
    setting('actionBar', 'background', 'Kleur van de balk', color),
    setting('actionBar', 'button', 'Knop', { kind: 'choice', options: { none: 'Geen', custom: 'Eigen link', youtube: 'Abonneren op YouTube' } }),
  ].map((item): Setting => ({ ...item, when: ({ actionBar }) => actionBar.enabled })),
  setting('actionBar', 'buttonText', 'Tekst op de knop', { kind: 'text' }, { when: ({ actionBar }) => actionBar.enabled && actionBar.button !== 'none' }),
  setting('actionBar', 'buttonLink', 'Link', link, { when: ({ actionBar }) => actionBar.enabled && actionBar.button === 'custom' }),
  setting('actionBar', 'youtubeChannel', 'YouTube-kanaal', { kind: 'text', placeholder: '@kanaalnaam' }, { when: ({ actionBar }) => actionBar.enabled && actionBar.button === 'youtube' }),
  setting('actionBar', 'buttonRadius', 'Ronding van de knop', rounding, { when: ({ actionBar }) => actionBar.enabled && actionBar.button !== 'none' }),
];
const RATIOS = { '16:9': 'Liggend 16:9', '9:16': 'Staand 9:16', '1:1': 'Vierkant 1:1', '4:3': 'Klassiek 4:3', '21:9': 'Breed 21:9' };
const drawRatio = (ratio: string) => <span className="ratio" style={{ aspectRatio: ratio.replace(':', ' / ') }} />;
const PRESETS: Record<keyof typeof builtInPresets, string> = { default: 'Standaardspeler', course: 'Cursus', simple: 'Weinig knoppen', minimal: 'Alleen de startknop', youtube: 'YouTube zonder titel' };
const POSITIONS: Record<OverlayPosition, string> = { 'top-left': 'Linksboven', 'top-right': 'Rechtsboven', 'bottom-left': 'Linksonder', 'bottom-right': 'Rechtsonder', center: 'Midden' };

export function VideoEditorPage({ id }: { id: string }) {
  const { data, error, reload } = useLoad(load);
  if (!data) return <main className="page"><Pending error={error} onRetry={reload} /></main>;
  const media = data.media.find((item) => item.id === id);
  if (!media) return <main className="page"><h1>Deze video bestaat niet meer</h1><p><a href="#/videos">Naar je video's</a></p></main>;
  return <VideoEditor saved={media} styles={data.styles} settings={data.settings} />;
}

type Keyed<T> = T & { key: string };
const withKeys = <T extends object>(items: T[] | undefined): Array<Keyed<T>> => (items ?? []).map((item) => ({ ...item, key: crypto.randomUUID() }));
const withoutKeys = <T extends object>(items: Array<Keyed<T>>): T[] => items.map(({ key: _key, ...item }) => item as unknown as T);

/** Zet lege waarden weg, zodat alleen echte keuzes in de opgeslagen video staan. */
function tidy(config: MediaItem): MediaItem {
  return Object.fromEntries(Object.entries(config).filter(([, value]) => value !== undefined && value !== '' && value !== false && !(Array.isArray(value) && value.length === 0))) as unknown as MediaItem;
}

function linkError(src: string): string | null {
  try {
    parseSource(src);
    return null;
  } catch (error) {
    return messageOf(error);
  }
}

function VideoEditor({ saved, styles, settings }: { saved: Media; styles: SavedStyle[]; settings: Settings }) {
  const [title, setTitle] = useState(saved.title);
  const [link, setLink] = useState(() => (typeof saved.config.src === 'string' ? saved.config.src : saved.config.src.id));
  const [base, setBase] = useState(saved.config);
  const [published, setPublished] = useState(saved.published);
  const [isPrivate, setPrivate] = useState(saved.private);
  const [isProtected, setProtected] = useState(saved.protected);
  const [chapters, setChapters] = useState(() => withKeys(saved.config.chapters));
  const [captions, setCaptions] = useState(() => withKeys(saved.config.captions));
  const [overlays, setOverlays] = useState(saved.config.overlays ?? []);
  const [controller, setController] = useState<PlayerController | null>(null);
  /** De bron waarop het slot nu echt zit; het voorbeeld speelt die via de beveiligde weg af. */
  const [lockedSrc, setLockedSrc] = useState(saved.protected ? saved.config.src : null);
  const [group, setGroup] = useState<string | null>('Video');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<{ text: string; snapshot: string } | null>(null);

  const invalid = linkError(link);
  // Tijdens het typen blijft het voorbeeld op de laatste bruikbare link staan.
  const config = tidy({ ...base, chapters: withoutKeys<Chapter>(chapters), captions: withoutKeys<CaptionTrack>(captions).filter((track) => track.src), overlays });
  const snapshot = JSON.stringify({ title, link, config, published, isPrivate, isProtected });
  const [stored, setStored] = useState(snapshot);
  const dirty = snapshot !== stored;
  useUnsavedGuard(dirty);
  // Een foutmelding hoort bij de invoer van toen en verdwijnt zodra die verandert.
  const error = failure?.snapshot === snapshot ? failure.text : null;

  const patch = (changes: Partial<MediaItem>) => setBase((current) => ({ ...current, ...changes }));
  const options = base.options ?? {};
  const setOptions = (next: NonNullable<MediaItem['options']>) => patch({ options: next });
  const source = parseSource(base.src);
  const canLock = source.type === 'cloudflare' && settings.connections.stream;
  const preview = playable({ id: saved.id, config, protected: config.src === lockedSrc });
  const effective = mergePresets(options);
  const chosen = typeof base.preset === 'string' ? base.preset : '';
  const styleId = chosen || settings.defaultStyle || '';
  const style = styles.find((item) => item.id === styleId)?.config ?? (chosen in builtInPresets ? chosen : undefined);
  const now = () => formatTime(controller?.getState().currentTime ?? 0);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setFailure(null);
    try {
      await action();
    } catch (cause) {
      setFailure({ text: messageOf(cause), snapshot });
    }
    setBusy(false);
  };
  const save = () => run(async () => {
    if (invalid) throw new Error(invalid);
    if (!title.trim()) throw new Error('Geef de video een titel.');
    const wrong = chapters.find((chapter) => parseTime(chapter.time) === null || !chapter.title.trim());
    if (wrong) throw new Error(`Hoofdstuk "${wrong.title || wrong.time}" mist een titel of een tijd zoals 1:20.`);
    await api.saveMedia({ id: saved.id, title, config, published, private: isPrivate, protected: isProtected });
    setStored(snapshot);
    setLockedSrc(isProtected ? config.src : null);
  });
  const remove = () => {
    if (window.confirm(`"${title}" verwijderen? De speler verdwijnt dan overal. Het bestand bij de videodienst blijft bestaan.`)) {
      void run(async () => { await api.deleteMedia(saved.id); setStored(snapshot); go('videos'); });
    }
  };

  return (
    <main className="editor">
      <EditorBar back="#/videos" backLabel="Terug naar je video's" title={title || 'Video'} dirty={dirty} busy={busy} error={error} onSave={() => void save()}><Status media={{ published }} /></EditorBar>
      <div className="hall">
        <Stage key={preview.src === config.src ? 'open' : 'slot'} media={preview} title={title} style={style} onController={setController} />
      </div>
      <Timeline controller={controller} chapters={config.chapters ?? []} overlays={overlays} config={effective}
        onOpen={(next, percent) => { setGroup(next); if (controller) void jumpTo(controller, percent); }} />
      <Groups label="Instellingen van de video" active={group} onActive={setGroup} groups={[
        { title: 'Video', content: (
          <>
            <Toggle label="Gepubliceerd" checked={published} onChange={setPublished} help={published ? undefined : 'Alleen jij ziet deze video, zolang je bent ingelogd.'} />
            <Text label="Titel" value={title} onChange={setTitle} />
            <Text label="Link naar de video" value={link} onChange={(value) => { setLink(value); if (!linkError(value)) patch({ src: value.trim() }); }} />
            {invalid && <Notice>{invalid}</Notice>}
            <div className="field">
              <label htmlFor="style">Stijl</label>
              <select id="style" value={chosen} onChange={(event) => patch({ preset: event.currentTarget.value || undefined })}>
                <option value="">Standaard{settings.defaultStyle ? `: ${styles.find((item) => item.id === settings.defaultStyle)?.name ?? ''}` : ''}</option>
                {styles.length > 0 && <optgroup label="Jouw stijlen">{styles.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</optgroup>}
                <optgroup label="Ingebouwd">{Object.entries(PRESETS).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</optgroup>
              </select>
              <small><a href={styles.some((item) => item.id === styleId) ? `#/stijlen/${styleId}` : '#/stijlen'}>Stijl aanpassen</a></small>
            </div>
            <Choice label="Verhouding" value={base.aspectRatio ?? '16:9'} options={RATIOS} draw={drawRatio} onChange={(aspectRatio) => patch({ aspectRatio })} />
            <Text label="Beschrijving" value={base.description ?? ''} multiline help="Voor Google en de deelbare pagina." onChange={(description) => patch({ description })} />
            <button type="button" className="quiet danger" disabled={busy} onClick={remove}>Video verwijderen</button>
          </>
        ) },
        { title: 'Beveiliging', content: (
          <>
            {!canLock && <Notice tone="info">{source.type === 'cloudflare' ? 'Zet eerst de koppeling met Cloudflare Stream aan. In de handleiding staat hoe.' : 'Deze video is te downloaden en dat kan geen speler tegenhouden: de videodienst geeft hem zelf vrij. Upload hem naar Cloudflare om hem op slot te zetten.'}</Notice>}
            <Toggle label="Kopieerslot" checked={isProtected} disabled={!canLock && !isProtected} onChange={(on) => { setProtected(on); if (!on) setPrivate(false); }}
              help="De video komt versleuteld binnen, zonder link om te downloaden. In beeld staat een kijkcode waarmee je een lek terugvindt." />
            <Toggle label="Alleen voor leden" checked={isPrivate} disabled={!canLock && !isPrivate} onChange={(on) => { setPrivate(on); if (on) setProtected(true); }}
              help="Alleen wie op jouw website is ingelogd kan kijken. Je website moet dat aan de videoserver doorgeven." />
            <small>Schermopnames houdt dit niet tegen. <a href="#/beveiliging">Wat het kopieerslot wel en niet doet</a></small>
          </>
        ) },
        { title: 'Beeld', content: (
          <>
            <ImageField label="Stilstaand beeld" value={base.poster} help="Leeg: het beeld van de videodienst." onChange={(poster) => patch({ poster })} />
            <Toggle label="Zonder geluid alvast laten spelen" checked={base.mutedPreview ?? false} help="Een klik start de video vanaf het begin, met geluid." onChange={(mutedPreview) => patch({ mutedPreview })} />
            {base.mutedPreview && (
              <>
                <Range label="Lengte van het voorproefje" value={base.previewSeconds ?? 0} min={0} max={60} unit={base.previewSeconds ? ' s' : ' (hele video)'} onChange={(previewSeconds) => patch({ previewSeconds: previewSeconds || undefined })} />
                <ImageField label="Afbeelding over het voorproefje" value={base.previewImage} onChange={(previewImage) => patch({ previewImage })} />
                <Toggle label="Ondertitels tonen in het voorproefje" checked={base.previewCaptions ?? false} onChange={(previewCaptions) => patch({ previewCaptions })} />
              </>
            )}
            <Toggle label="Meteen starten met geluid" checked={base.autoplay ?? false} help="Browsers houden dit vaak tegen; dan blijft de startknop staan." onChange={(autoplay) => patch({ autoplay })} />
          </>
        ) },
        { title: 'Hoofdstukken', content: (
          <>
            {chapters.map((chapter) => (
              <div className="row" key={chapter.key}>
                <input aria-label="Tijd" className="time" value={typeof chapter.time === 'number' ? formatTime(chapter.time) : chapter.time} onChange={(event) => { const time = event.currentTarget.value; setChapters((list) => list.map((item) => (item.key === chapter.key ? { ...item, time } : item))); }} />
                <input aria-label="Titel van het hoofdstuk" value={chapter.title} onChange={(event) => { const text = event.currentTarget.value; setChapters((list) => list.map((item) => (item.key === chapter.key ? { ...item, title: text } : item))); }} />
                <button type="button" className="quiet" aria-label={`Hoofdstuk ${chapter.title} verwijderen`} onClick={() => setChapters((list) => list.filter((item) => item.key !== chapter.key))}>Wissen</button>
              </div>
            ))}
            <button type="button" onClick={() => setChapters((list) => [...list, { key: crypto.randomUUID(), time: now(), title: '' }])}>Hoofdstuk toevoegen</button>
            <small>Een nieuw hoofdstuk krijgt de tijd waarop het voorbeeld nu staat.</small>
          </>
        ) },
        { title: 'Ondertitels', content: (
          <>
            {captions.map((track) => (
              <div className="row" key={track.key}>
                <input aria-label="Naam van de taal" value={track.label} onChange={(event) => { const label = event.currentTarget.value; setCaptions((list) => list.map((item) => (item.key === track.key ? { ...item, label } : item))); }} />
                <input aria-label="Taalcode" className="time" value={track.lang} onChange={(event) => { const lang = event.currentTarget.value; setCaptions((list) => list.map((item) => (item.key === track.key ? { ...item, lang } : item))); }} />
                <button type="button" className="quiet" aria-label={`Ondertitels ${track.label} verwijderen`} onClick={() => setCaptions((list) => list.filter((item) => item.key !== track.key))}>Wissen</button>
              </div>
            ))}
            <Upload label="Ondertitels uploaden" accept=".vtt,.srt,text/vtt" prepare={(file) => new Blob([file], { type: 'text/vtt' })}
              onUploaded={(src) => setCaptions((list) => [...list, { key: crypto.randomUUID(), src, label: 'Nederlands', lang: 'nl' }])} />
            {source.type === 'cloudflare' && settings.connections.stream && <GenerateCaptions id={saved.id} />}
          </>
        ) },
        { title: 'Lagen', content: (
          <>
            {overlays.map((overlay) => (
              <OverlayFields key={overlay.id} overlay={overlay} onChange={(next) => setOverlays((list) => list.map((item) => (item.id === overlay.id ? next : item)))} onRemove={() => setOverlays((list) => list.filter((item) => item.id !== overlay.id))} />
            ))}
            <button type="button" onClick={() => setOverlays((list) => [...list, { id: crypto.randomUUID(), text: 'Nieuwe tekst', from: now(), position: 'top-left' }])}>Tekst of beeld toevoegen</button>
          </>
        ) },
        { title: 'E-mailformulier', content: <SettingsFields settings={emailSettings} config={options} onChange={setOptions} /> },
        { title: 'Aanbod', content: <SettingsFields settings={offerSettings} config={options} onChange={setOptions} /> },
        { title: 'Balk eronder', content: <SettingsFields settings={barSettings} config={options} onChange={setOptions} /> },
        { title: 'Plaatsen', content: <EmbedCode media={{ ...saved, protected: isProtected }} published={published} ratio={base.aspectRatio ?? '16:9'} hasSites={settings.sites.length > 0} /> },
      ]} />
    </main>
  );
}

function OverlayFields({ overlay, onChange, onRemove }: { overlay: TimedOverlay; onChange: (overlay: TimedOverlay) => void; onRemove: () => void }) {
  const set = (changes: Partial<TimedOverlay>) => onChange({ ...overlay, ...changes });
  const time = (value: number | string | undefined) => (typeof value === 'number' ? formatTime(value) : (value ?? ''));
  return (
    <div className="overlay-fields">
      <Text label="Tekst" value={overlay.text ?? ''} onChange={(text) => set({ text })} />
      <ImageField label="Afbeelding" value={overlay.image} onChange={(image) => set({ image })} />
      <Text label="Link" type="url" placeholder="https://…" value={overlay.link ?? ''} onChange={(link) => set({ link: link || undefined })} />
      <div className="row">
        <Text label="Van" value={time(overlay.from)} onChange={(from) => set({ from })} />
        <Text label="Tot" value={time(overlay.to)} placeholder="einde" onChange={(to) => set({ to: to || undefined })} />
      </div>
      <Choice label="Plaats" value={overlay.position ?? 'top-left'} options={POSITIONS} onChange={(position) => set({ position: position as OverlayPosition })} />
      <button type="button" className="quiet danger" onClick={onRemove}>Verwijderen</button>
    </div>
  );
}

function GenerateCaptions({ id }: { id: string }) {
  const [status, setStatus] = useState<{ text: string; tone: 'info' | 'error' } | null>(null);
  const generate = async () => {
    setStatus({ text: 'Bezig met aanvragen', tone: 'info' });
    try {
      await api.createCaptions(id, 'nl');
      setStatus({ text: 'Cloudflare maakt nu Nederlandse ondertitels. Ze verschijnen vanzelf in de speler.', tone: 'info' });
    } catch (cause) {
      setStatus({ text: messageOf(cause), tone: 'error' });
    }
  };
  return <><button type="button" onClick={() => void generate()}>Nederlandse ondertitels laten maken</button>{status && <Notice tone={status.tone}>{status.text}</Notice>}</>;
}

function EmbedCode({ media, published, ratio, hasSites }: { media: Media; published: boolean; ratio: string; hasSites: boolean }) {
  const { origin } = window.location;
  return (
    <>
      {!published && <Notice tone="info">Zet de video op Gepubliceerd, anders zien bezoekers niets.</Notice>}
      <CopyCode label="Overal: iframe" code={`<iframe src="${origin}/embed/${media.id}" title="${media.title.replace(/"/g, '&quot;')}" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen style="width:100%;aspect-ratio:${ratio.replace(':', '/')};border:0"></iframe>`} />
      <CopyCode label="React" code={`import { RemotePlayer } from 'prestige-player';\nimport 'prestige-player/styles.css';\n\n<RemotePlayer server="${origin}" id="${media.id}" />`} />
      <CopyCode label="Gewone HTML" code={`<script type="module" src="${origin}/prestige-player.js"></script>\n<prestige-player media="${media.id}"></prestige-player>`} />
      {!hasSites && <small>{media.protected ? 'Dit werkt pas' : 'React en gewone HTML werken pas'} als je website bij <a href="#/instellingen">Instellingen</a> staat.{!media.protected && ' Het iframe werkt meteen.'}</small>}
      <p><a href={`/v/${media.id}`} target="_blank" rel="noopener">Deelbare pagina openen</a></p>
    </>
  );
}
