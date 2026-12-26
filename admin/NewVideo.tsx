import { useState, type FormEvent } from 'react';
import { formatTime, parseSource } from '../src';
import { api, freeId, messageOf, sendVideo, useLoad } from './api';
import { go } from './route';
import { Notice, Pending } from './ui';

const MAX_UPLOAD = 200 * 1024 * 1024;

/** Maakt een concept en opent het bewerkscherm. Wat op slot kan, gaat meteen op slot. */
async function create(title: string, src: string): Promise<void> {
  const { type } = parseSource(src);
  const { connections } = await api.settings();
  const id = freeId(title, ['nieuw', ...(await api.media()).map((item) => item.id)]);
  await api.saveMedia({ id, title, published: false, private: false, protected: type === 'cloudflare' && connections.stream, config: { src } });
  go(`videos/${id}`);
}

function durationOf(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    const url = URL.createObjectURL(file);
    const finish = (action: () => void) => { URL.revokeObjectURL(url); action(); };
    video.preload = 'metadata';
    video.onloadedmetadata = () => finish(() => resolve(video.duration));
    video.onerror = () => finish(() => reject(new Error('Deze browser kan het bestand niet lezen. Upload het via het Cloudflare-dashboard.')));
    video.src = url;
  });
}

export function NewVideo() {
  const settings = useLoad(api.settings);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await create(String(form.get('title')).trim(), String(form.get('src')).trim());
    } catch (cause) {
      setError(messageOf(cause));
      setBusy(false);
    }
  };
  return (
    <main className="page narrow">
      <h1>Video toevoegen</h1>
      <p className="lead">Alleen video's op Cloudflare kunnen tegen kopiëren worden beveiligd. YouTube, Loom en Vimeo geven de video zelf vrij, en een link naar een los bestand kan iedereen openen.</p>
      <form className="stack" onSubmit={(event) => void submit(event)}>
        <label className="field"><span>Link naar de video</span><input name="src" required placeholder="https://www.loom.com/share/…" autoFocus /><small>Van Cloudflare, YouTube, Loom of Vimeo, of een link naar een mp4-, m3u8- of mp3-bestand.</small></label>
        <label className="field"><span>Titel</span><input name="title" required maxLength={200} /></label>
        {error && <Notice>{error}</Notice>}
        <button className="primary" type="submit" disabled={busy}>{busy ? 'Bezig met toevoegen' : 'Video toevoegen'}</button>
      </form>
      {settings.data?.connections.stream && <CloudflareVideos />}
      {settings.data && !settings.data.connections.stream && <p className="hint">Wil je hier ook bestanden uploaden, zet dan de koppeling met Cloudflare Stream aan. In de handleiding staat hoe.</p>}
    </main>
  );
}

function CloudflareVideos() {
  const list = useLoad(api.stream);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const upload = async (file: File) => {
    setError(null);
    try {
      if (file.size > MAX_UPLOAD) throw new Error('Hier kun je bestanden tot 200 MB uploaden. Zet een groter bestand via het Cloudflare-dashboard klaar; daarna staat het in deze lijst.');
      setProgress(0);
      const name = file.name.replace(/\.\w+$/, '');
      const { uploadURL } = await api.createUpload(name, await durationOf(file));
      await sendVideo(uploadURL, file, setProgress);
      list.reload();
    } catch (cause) {
      setError(messageOf(cause));
    }
    setProgress(null);
  };
  return (
    <section aria-labelledby="stream">
      <h2 id="stream">Of kies uit Cloudflare Stream</h2>
      <label className="upload" data-busy={progress !== null || undefined}>{progress === null ? 'Video uploaden' : `Uploaden: ${progress}%`}
        <input type="file" accept="video/*" disabled={progress !== null} onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) void upload(file);
        }} />
      </label>
      {error && <Notice>{error}</Notice>}
      {!list.data ? <Pending error={list.error} onRetry={list.reload} /> : list.data.length === 0 ? <p>Er staan nog geen video's in je Cloudflare-account.</p> : (
        <ul className="wall">
          {list.data.map((item) => (
            <li key={item.id}>
              <button type="button" className="poster" disabled={!item.ready} onClick={() => create(item.name, item.src).catch((cause: unknown) => setError(messageOf(cause)))}>
                <span className="thumb">{item.ready && !item.private && <img src={item.thumbnail} alt="" loading="lazy" />}</span>
                <strong>{item.name}</strong><span className="poster-facts">{item.ready ? formatTime(item.duration) : 'Wordt nog verwerkt'}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
