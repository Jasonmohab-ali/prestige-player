import { useMemo, useState, type FormEvent } from 'react';
import {
  parseSource, Playlist, Popup, PrestigePlayer, PrestigeProvider, Timestamp, VideoReport,
  type AnalyticsAdapter, type PresetInput, type Skin, type ViewReport,
} from '../src';
import { media, sourceNames, type SourceName } from './media';

const SKINS: Record<Skin, string> = { modern: 'Modern', business: 'Business', stacked: 'Stacked', basic: 'Simple', pill: 'Floating' };
const FEATURES = {
  email: 'Ask for an email address at 20%',
  cta: 'Offer at the end',
  bar: 'Action bar below the video',
  watermark: 'Watermark with email address',
  sticky: 'Stick to the corner when scrolling',
  resume: 'Remember position',
  graph: 'Most watched parts',
  glow: 'Glow around the video',
} as const;
type Feature = keyof typeof FEATURES;
/** Stands in for the views that the Worker counts. */
const SAMPLE_VIEWS = [40, 41, 38, 30, 27, 26, 29, 36, 39, 37, 28, 24, 22, 21, 25, 33, 34, 27, 20, 18];
const COLORS = ['#ffffff', '#1f5fbf', '#1d7a4f', '#b3203f'];

function buildOptions(skin: Skin, brandColor: string, on: ReadonlySet<Feature>): PresetInput {
  return {
    skin,
    style: { brandColor, ...(on.has('glow') && { glow: true }) },
    search: { enabled: true },
    ...(on.has('email') && { emailCapture: { enabled: true, at: 20, allowSkip: true, headline: 'Want to keep watching? Leave your email address' } }),
    ...(on.has('cta') && { callToAction: { enabled: true, headline: 'Ready for the next step?', buttonText: 'See the offer', link: '#aanbod' } }),
    ...(on.has('bar') && { actionBar: { enabled: true, text: 'Read all about it in the guide', button: 'custom', buttonText: 'Open guide', buttonLink: '#handleiding' } }),
    ...(on.has('watermark') && { watermark: { enabled: true } }),
    ...((on.has('sticky') || on.has('resume') || on.has('graph')) && { behavior: { stickyOnScroll: on.has('sticky'), savePosition: on.has('resume'), mostWatched: on.has('graph') } }),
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
      setLinkError(error instanceof Error ? error.message : 'This link is not recognized.');
    }
  };

  return (
    <div className="workbench">
      <div className="screen">
        <PrestigePlayer {...(ownLink ? { src: ownLink, title: 'Own video' } : { mediaId: source })} options={options}
          {...(features.has('graph') && { popularity: SAMPLE_VIEWS })} {...(features.has('glow') && { aspectRatio: '4:3' })}
          viewer={{ ...(features.has('watermark') && { email: 'viewer@example.com' }) }} analytics={analytics} onEmail={() => undefined} />
        {!ownLink && source === 'cloudflare' && (
          <p className="moments">Jump to <Timestamp time="0:10" videoId="cloudflare" /> or <Timestamp time="0:22" videoId="cloudflare" />.</p>
        )}
      </div>

      <div className="settings">
        <fieldset>
          <legend>Source</legend>
          <div className="choices">
            {(Object.keys(sourceNames) as SourceName[]).map((name) => (
              <button key={name} type="button" aria-pressed={!ownLink && name === source} onClick={() => { setSource(name); setOwnLink(null); }}>{sourceNames[name]}</button>
            ))}
          </div>
          <form className="own-link" onSubmit={openLink}>
            <label htmlFor="link">Or paste your own video link</label>
            <div><input id="link" name="link" type="url" required placeholder="https://…" aria-describedby={linkError ? 'link-error' : undefined} /><button type="submit">Open</button></div>
            {linkError && <p id="link-error" role="alert">{linkError}</p>}
          </form>
        </fieldset>
        <fieldset>
          <legend>Look</legend>
          <div className="choices">
            {(Object.keys(SKINS) as Skin[]).map((name) => <button key={name} type="button" aria-pressed={name === skin} onClick={() => setSkin(name)}>{SKINS[name]}</button>)}
          </div>
          <div className="colors">
            {COLORS.map((value) => <button key={value} type="button" aria-label={`Brand color ${value}`} aria-pressed={value === color} style={{ background: value }} onClick={() => setColor(value)} />)}
          </div>
        </fieldset>
        <fieldset>
          <legend>Features</legend>
          {(Object.keys(FEATURES) as Feature[]).map((name) => (
            <label key={name} className="check"><input type="checkbox" checked={features.has(name)} onChange={() => toggle(name)} />{FEATURES[name]}</label>
          ))}
        </fieldset>
      </div>

      <details className="code">
        <summary>Code for this player</summary>
        <pre tabIndex={0}><code>{`<PrestigePlayer\n  src="${src}"\n  options={${JSON.stringify(options, null, 2).replace(/\n/g, '\n  ')}}\n/>`}</code></pre>
      </details>
    </div>
  );
}

const lessons = [
  { id: 'lesson-1', title: 'Introduction', src: media.cloudflare.src, duration: '0:30' },
  { id: 'lesson-2', title: 'Getting started', src: media.file.src, duration: '0:10' },
  { id: 'lesson-3', title: 'Going deeper', src: media.youtube.src, duration: '10:34' },
];

export function App() {
  const [report, setReport] = useState<ViewReport | null>(null);
  return (
    <PrestigeProvider media={media}>
      <header className="top">
        <h1>Prestige Player</h1>
        <p>One player for your videos on Cloudflare, YouTube, Loom, Vimeo or your own server. Turn on what you need below and copy the code.</p>
      </header>
      <main>
        <Workbench onReport={setReport} />

        <section aria-labelledby="analytics">
          <h2 id="analytics">Where viewers drop off</h2>
          {report
            ? <VideoReport stats={{
                videoId: report.videoId, title: report.title ?? null, views: 1, secondsWatched: report.secondsWatched, duration: report.duration,
                averagePercent: [...report.buckets].filter((seen) => seen === '1').length, retention: [...report.buckets].map(Number),
              }} />
            : <p>Play the video above. After 15 seconds your own viewing behavior shows up here; the Worker adds this up for all your viewers.</p>}
        </section>

        <section aria-labelledby="playlist">
          <h2 id="playlist">Playlist</h2>
          <Playlist heading="Sample course" singular="lesson" plural="lessons" items={lessons} />
        </section>

        <section aria-labelledby="popup" className="pair">
          <div>
            <h2 id="popup">Popup</h2>
            <p>The video opens large over the page and stops as soon as you close it.</p>
            <Popup mediaId="cloudflare" videoId="popup" buttonText="Watch the video" autoplay />
          </div>
          <div>
            <h2>Audio</h2>
            <p>For podcasts and audio clips, with the same buttons and analytics.</p>
            <PrestigePlayer mediaId="audio" />
          </div>
        </section>
      </main>
    </PrestigeProvider>
  );
}
