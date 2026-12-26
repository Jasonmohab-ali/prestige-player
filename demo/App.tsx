import { useMemo, useState, type FormEvent } from 'react';
import {
  parseSource, Playlist, Popup, PrestigePlayer, PrestigeProvider, Timestamp, VideoReport,
  type AnalyticsAdapter, type PresetInput, type Skin, type ViewReport,
} from '../src';
import { media, sourceNames, type SourceName } from './media';

const SKINS: Record<Skin, string> = { modern: 'Modern', business: 'Zakelijk', stacked: 'Gestapeld', basic: 'Eenvoudig', pill: 'Zwevend' };
const FEATURES = {
  email: 'E-mailadres vragen op 20%',
  cta: 'Aanbod aan het einde',
  bar: 'Actiebalk onder de video',
  watermark: 'Watermerk met e-mailadres',
  sticky: 'Meebewegen bij scrollen',
  resume: 'Positie onthouden',
} as const;
type Feature = keyof typeof FEATURES;
const COLORS = ['#b3203f', '#1f5fbf', '#1d7a4f', '#6b3fa0'];

function buildOptions(skin: Skin, brandColor: string, on: ReadonlySet<Feature>): PresetInput {
  return {
    skin,
    style: { brandColor },
    search: { enabled: true },
    ...(on.has('email') && { emailCapture: { enabled: true, at: 20, allowSkip: true, headline: 'Verder kijken? Laat je e-mailadres achter' } }),
    ...(on.has('cta') && { callToAction: { enabled: true, headline: 'Klaar voor de volgende stap?', buttonText: 'Bekijk het aanbod', link: '#aanbod' } }),
    ...(on.has('bar') && { actionBar: { enabled: true, text: 'Alles nalezen in de handleiding', button: 'custom', buttonText: 'Open handleiding', buttonLink: '#handleiding' } }),
    ...(on.has('watermark') && { watermark: { enabled: true } }),
    ...((on.has('sticky') || on.has('resume')) && { behavior: { stickyOnScroll: on.has('sticky'), savePosition: on.has('resume') } }),
  };
}

function Workbench({ onReport }: { onReport: (report: ViewReport) => void }) {
  const [source, setSource] = useState<SourceName>('cloudflare');
  const [ownLink, setOwnLink] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [skin, setSkin] = useState<Skin>('modern');
  const [color, setColor] = useState(COLORS[0]!);
  const [features, setFeatures] = useState<ReadonlySet<Feature>>(new Set());
  const analytics = useMemo<AnalyticsAdapter[]>(() => [{ onReport: (report) => onReport(report) }], [onReport]);
  const options = buildOptions(skin, color, features);
  const src = ownLink ?? media[source].src;

  const toggle = (feature: Feature) => setFeatures((current) => {
    const next = new Set(current);
    if (!next.delete(feature)) next.add(feature);
    return next;
  });
  const openLink = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const link = String(new FormData(event.currentTarget).get('link')).trim();
    try {
      parseSource(link);
      setOwnLink(link);
      setLinkError(null);
    } catch (error) {
      setLinkError(error instanceof Error ? error.message : 'Deze link wordt niet herkend.');
    }
  };

  return (
    <div className="workbench">
      <div className="screen">
        <PrestigePlayer {...(ownLink ? { src: ownLink, title: 'Eigen video' } : { mediaId: source })} options={options}
          viewer={{ ...(features.has('watermark') && { email: 'kijker@voorbeeld.nl' }) }} analytics={analytics} onEmail={() => undefined} />
        {!ownLink && source === 'cloudflare' && (
          <p className="moments">Spring naar <Timestamp time="0:10" videoId="cloudflare" /> of <Timestamp time="0:22" videoId="cloudflare" />.</p>
        )}
      </div>

      <div className="settings">
        <fieldset>
          <legend>Bron</legend>
          <div className="choices">
            {(Object.keys(sourceNames) as SourceName[]).map((name) => (
              <button key={name} type="button" aria-pressed={!ownLink && name === source} onClick={() => { setSource(name); setOwnLink(null); }}>{sourceNames[name]}</button>
            ))}
          </div>
          <form className="own-link" onSubmit={openLink}>
            <label htmlFor="link">Of plak je eigen videolink</label>
            <div><input id="link" name="link" type="url" required placeholder="https://…" aria-describedby={linkError ? 'link-error' : undefined} /><button type="submit">Openen</button></div>
            {linkError && <p id="link-error" role="alert">{linkError}</p>}
          </form>
        </fieldset>
        <fieldset>
          <legend>Uiterlijk</legend>
          <div className="choices">
            {(Object.keys(SKINS) as Skin[]).map((name) => <button key={name} type="button" aria-pressed={name === skin} onClick={() => setSkin(name)}>{SKINS[name]}</button>)}
          </div>
          <div className="colors">
            {COLORS.map((value) => <button key={value} type="button" aria-label={`Merkkleur ${value}`} aria-pressed={value === color} style={{ background: value }} onClick={() => setColor(value)} />)}
          </div>
        </fieldset>
        <fieldset>
          <legend>Functies</legend>
          {(Object.keys(FEATURES) as Feature[]).map((name) => (
            <label key={name} className="check"><input type="checkbox" checked={features.has(name)} onChange={() => toggle(name)} />{FEATURES[name]}</label>
          ))}
        </fieldset>
      </div>

      <details className="code">
        <summary>Code voor deze speler</summary>
        <pre tabIndex={0}><code>{`<PrestigePlayer\n  src="${src}"\n  options={${JSON.stringify(options, null, 2).replace(/\n/g, '\n  ')}}\n/>`}</code></pre>
      </details>
    </div>
  );
}

const lessons = [
  { id: 'les-1', title: 'Kennismaken', src: media.cloudflare.src, duration: '0:30' },
  { id: 'les-2', title: 'Aan de slag', src: media.bestand.src, duration: '0:10' },
  { id: 'les-3', title: 'Verdieping', src: media.youtube.src, duration: '10:34' },
];

export function App() {
  const [report, setReport] = useState<ViewReport | null>(null);
  return (
    <PrestigeProvider media={media}>
      <header className="top">
        <h1>Prestige Player</h1>
        <p>Eén speler voor je video's op Cloudflare, YouTube, Loom, Vimeo of je eigen server. Zet hieronder aan wat je nodig hebt en kopieer de code.</p>
      </header>
      <main>
        <Workbench onReport={setReport} />

        <section aria-labelledby="cijfers">
          <h2 id="cijfers">Waar kijkers afhaken</h2>
          {report
            ? <VideoReport stats={{
                videoId: report.videoId, title: report.title ?? null, views: 1, secondsWatched: report.secondsWatched, duration: report.duration,
                averagePercent: [...report.buckets].filter((seen) => seen === '1').length, retention: [...report.buckets].map(Number),
              }} />
            : <p>Speel de video hierboven af. Na 15 seconden zie je hier jouw eigen kijkgedrag; de Worker telt dit op voor al je kijkers.</p>}
        </section>

        <section aria-labelledby="playlist">
          <h2 id="playlist">Playlist</h2>
          <Playlist heading="Voorbeeldcursus" singular="les" plural="lessen" items={lessons} />
        </section>

        <section aria-labelledby="popup" className="pair">
          <div>
            <h2 id="popup">Popup</h2>
            <p>De video opent groot over de pagina en stopt zodra je hem sluit.</p>
            <Popup mediaId="cloudflare" videoId="popup" buttonText="Bekijk de video" autoplay />
          </div>
          <div>
            <h2>Audio</h2>
            <p>Voor podcasts en geluidsfragmenten, met dezelfde knoppen en statistieken.</p>
            <PrestigePlayer mediaId="audio" />
          </div>
        </section>
      </main>
    </PrestigeProvider>
  );
}
