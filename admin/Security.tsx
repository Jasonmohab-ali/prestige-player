import { useState, type FormEvent } from 'react';
import { parseSource } from '../src';
import { api, messageOf, playable, useLoad, when, type Media, type PlayRecord } from './api';
import { Icon } from './icons';
import { Notice, Pending, Thumb } from './ui';
import { SERVICES } from './Videos';

const load = async (signal: AbortSignal) => {
  const [media, settings] = await Promise.all([api.media(signal), api.settings(signal)]);
  return { media, canLock: settings.connections.stream };
};

/** Unlocked videos that can be locked come first, then those that cannot, then the locked ones. */
const urgency = (media: Media) => (media.protected ? 2 : parseSource(media.config.src).type === 'cloudflare' ? 0 : 1);

/** Shows which videos are locked, and looks up a viewer code from a leaked recording. */
export function Security() {
  const { data, error, reload, set } = useLoad(load);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const lock = async (media: Media) => {
    if (!data) return;
    setBusy(media.id);
    setFailed(null);
    try {
      const saved = await api.saveMedia({ ...media, protected: true });
      set({ ...data, media: data.media.map((item) => (item.id === saved.id ? saved : item)) });
    } catch (cause) {
      setFailed(messageOf(cause));
    }
    setBusy(null);
  };
  return (
    <main className="page">
      <h1>Security</h1>
      <FindCode example={data?.media.find((item) => item.protected)} />
      <section aria-labelledby="locks">
        <h2 id="locks">Which videos are locked</h2>
        {failed && <Notice>{failed}</Notice>}
        {!data ? <Pending error={error} onRetry={reload} /> : data.media.length === 0 ? <p>You have no videos yet.</p> : (
          <>
            {!data.canLock && <Notice tone="info">The copy lock needs a connection to Cloudflare Stream. The guide explains how to set it up.</Notice>}
            <ul className="locks">
              {[...data.media].sort((a, b) => urgency(a) - urgency(b)).map((media) => {
                const { type } = parseSource(media.config.src);
                return (
                  <li key={media.id} data-locked={media.protected || undefined}>
                    <Thumb config={playable(media)} />
                    <a href={`#/videos/${media.id}`}>{media.title}</a>
                    {media.protected
                      ? <span className="locked"><Icon name="security" />{media.private ? 'Locked, members only' : 'Locked'}</span>
                      : type === 'cloudflare'
                        ? <><span className="unlocked"><Icon name="open" />Can be downloaded</span>{data.canLock && <button type="button" disabled={busy !== null} aria-label={`Lock ${media.title}`} onClick={() => void lock(media)}>{busy === media.id ? 'Working' : 'Lock'}</button>}</>
                        : <span className="unlocked"><Icon name="open" />Can be downloaded, cannot be locked on {SERVICES[type]}</span>}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
      <section aria-labelledby="limits" className="limits">
        <h2 id="limits">What the copy lock does</h2>
        <div>
          <h3>What it stops</h3>
          <ul><li>Right-click and save</li><li>Copying the video link from the developer tools</li><li>Download extensions that look for a video file or stream</li><li>Passing the link on, if the video is for members only</li><li>Removing the watermark: the video then stops</li></ul>
        </div>
        <div>
          <h3>What it does not stop</h3>
          <ul><li>Recording or filming the screen. The watermark does show who it was.</li><li>Special software that captures the picture from the player itself. Only paid DRM helps against that.</li></ul>
        </div>
      </section>
    </main>
  );
}

function FindCode({ example }: { example: Media | undefined }) {
  const [code, setCode] = useState('');
  const [found, setFound] = useState<PlayRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setFound(null);
    setError(null);
    try {
      setFound(await api.findPlay(code.trim()));
    } catch (cause) {
      setError(messageOf(cause));
    }
    setBusy(false);
  };
  return (
    <section className="find-code" aria-labelledby="leak">
      <div>
        <h2 id="leak">Video leaked? Find out who watched it</h2>
        <p>Every protected video shows a six-character code. Enter it as you see it in the recording.</p>
        <form onSubmit={(event) => void submit(event)}>
          <span className="code"><input aria-label="Viewer code" placeholder="K7PQ2M" value={code} onChange={(event) => setCode(event.currentTarget.value.toUpperCase())} required maxLength={6} autoComplete="off" spellCheck={false} /></span>
          <button type="submit" className="primary" disabled={busy}>Look up</button>
        </form>
        {error && <Notice>{error}</Notice>}
        {found && <p className="found" role="status"><strong>{found.viewer ?? 'A viewer without an account'}</strong> opened "{found.title ?? 'a deleted video'}" on {when(found.created_at)}.</p>}
      </div>
      <figure>
        {example ? <Thumb config={playable(example)}><b>{code || 'K7PQ2M'}</b></Thumb> : <span className="thumb"><b>{code || 'K7PQ2M'}</b></span>}
        <figcaption>This is how the code appears.</figcaption>
      </figure>
    </section>
  );
}
