import { useState, type FormEvent } from 'react';
import { formatTime, parseSource, storedAudioId } from '../src';
import { api, freeId, messageOf, sendVideo, useLoad } from './api';
import { go } from './route';
import { Notice, Pending } from './ui';

const MAX_UPLOAD = 200 * 1024 * 1024;

/** Creates a draft and opens the editor. Anything that can be locked is locked right away. */
async function create(title: string, src: string): Promise<void> {
  const { type } = parseSource(src);
  const { connections } = await api.settings();
  const id = freeId(title, ['new', ...(await api.media()).map((item) => item.id)]);
  await api.saveMedia({ id, title, published: false, private: false, protected: storedAudioId(src) !== null || (type === 'cloudflare' && connections.stream), config: { src } });
  go(`videos/${id}`);
}

function durationOf(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    const url = URL.createObjectURL(file);
    const finish = (action: () => void) => { URL.revokeObjectURL(url); action(); };
    video.preload = 'metadata';
    video.onloadedmetadata = () => finish(() => resolve(video.duration));
    video.onerror = () => finish(() => reject(new Error('This browser cannot read the file. Upload it through the Cloudflare dashboard.')));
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
      <h1>Add video</h1>
      <p className="lead">Only videos on Cloudflare and audio you upload here can be protected against copying. YouTube, Loom and Vimeo hand out the video themselves, and anyone can open a link to a plain file.</p>
      <form className="stack" onSubmit={(event) => void submit(event)}>
        <label className="field"><span>Video link</span><input name="src" required placeholder="https://www.loom.com/share/…" autoFocus /><small>From Cloudflare, YouTube, Loom or Vimeo, or a link to an mp4, m3u8 or mp3 file.</small></label>
        <label className="field"><span>Title</span><input name="title" required maxLength={200} /></label>
        {error && <Notice>{error}</Notice>}
        <button className="primary" type="submit" disabled={busy}>{busy ? 'Adding video' : 'Add video'}</button>
      </form>
      {settings.data?.connections.audio && <AudioUpload />}
      {settings.data?.connections.stream && <CloudflareVideos />}
      {settings.data && !settings.data.connections.stream && <p className="hint">To upload files here as well, connect Cloudflare Stream. The guide explains how.</p>}
    </main>
  );
}

function AudioUpload() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const upload = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      await create(file.name.replace(/\.\w+$/, ''), await api.uploadAudio(file));
    } catch (cause) {
      setError(messageOf(cause));
      setBusy(false);
    }
  };
  return (
    <section aria-labelledby="audio">
      <h2 id="audio">Or upload audio</h2>
      <p>An mp3 of up to 60 MB, such as a podcast or a meditation. It gets the copy lock right away.</p>
      <label className="upload" data-busy={busy || undefined}>{busy ? 'Uploading' : 'Upload mp3'}
        <input type="file" accept="audio/mpeg,.mp3" disabled={busy} onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) void upload(file);
        }} />
      </label>
      {error && <Notice>{error}</Notice>}
    </section>
  );
}

function CloudflareVideos() {
  const list = useLoad(api.stream);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const upload = async (file: File) => {
    setError(null);
    try {
      if (file.size > MAX_UPLOAD) throw new Error('You can upload files up to 200 MB here. Upload a larger file through the Cloudflare dashboard; it will then appear in this list.');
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
      <h2 id="stream">Or choose from Cloudflare Stream</h2>
      <label className="upload" data-busy={progress !== null || undefined}>{progress === null ? 'Upload video' : `Uploading: ${progress}%`}
        <input type="file" accept="video/*" disabled={progress !== null} onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) void upload(file);
        }} />
      </label>
      {error && <Notice>{error}</Notice>}
      {!list.data ? <Pending error={list.error} onRetry={list.reload} /> : list.data.length === 0 ? <p>There are no videos in your Cloudflare account yet.</p> : (
        <ul className="wall">
          {list.data.map((item) => (
            <li key={item.id}>
              <button type="button" className="poster" disabled={!item.ready} onClick={() => create(item.name, item.src).catch((cause: unknown) => setError(messageOf(cause)))}>
                <span className="thumb">{item.ready && !item.private && <img src={item.thumbnail} alt="" loading="lazy" />}</span>
                <strong>{item.name}</strong><span className="poster-facts">{item.ready ? formatTime(item.duration) : 'Still processing'}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
