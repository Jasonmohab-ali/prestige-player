import { useMemo, useState } from 'react';
import { formatTime } from '../src';
import { api, messageOf, useLoad, when, type WebinarSession } from './api';
import { Icon } from './icons';
import { go } from './route';
import { Notice, Pending } from './ui';

const load = async (signal: AbortSignal) => {
  const [viewers, sessions, settings] = await Promise.all([api.viewers(signal), api.sessions(signal), api.settings(signal)]);
  return { viewers, sessions, isTracking: settings.trackViewers };
};

const sessionTime = (startsAt: string) => new Date(startsAt).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Registrations per start time; the next one comes first. */
function Sessions({ sessions }: { sessions: WebinarSession[] }) {
  return (
    <section aria-labelledby="sessions">
      <h2 id="sessions">Webinar sessions</h2>
      <table>
        <thead><tr><th scope="col">Starts, in your own time zone</th><th scope="col">Webinar</th><th scope="col">Registered</th></tr></thead>
        <tbody>
          {sessions.map((item) => (
            <tr key={`${item.videoId}|${item.startsAt}`}><th scope="row">{sessionTime(item.startsAt)}{Date.parse(item.startsAt) < Date.now() && <small>Has started</small>}</th><td>{item.title ?? item.videoId}</td><td>{item.registered}</td></tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export function Viewers() {
  const { data, error, reload } = useLoad(load);
  const [query, setQuery] = useState('');
  const shown = data?.viewers.filter((item) => `${item.viewer} ${item.name ?? ''}`.toLowerCase().includes(query.trim().toLowerCase())) ?? [];
  return (
    <main className="page">
      <header className="page-head">
        <h1>Viewers</h1>
        {data && data.viewers.length > 6 && <label className="search"><Icon name="search" /><input type="search" aria-label="Search viewers" placeholder="Search viewers" value={query} onChange={(event) => setQuery(event.currentTarget.value)} /></label>}
        {data?.viewers.some((item) => item.email) && <a className="primary" href="/api/emails.csv" download>Download email addresses</a>}
      </header>
      {data && !data.isTracking && <Notice tone="info">You only see who filled in the email form or registered. To also keep what each person watches, turn that on under <a href="#/settings">Settings</a>.</Notice>}
      {!data ? <Pending error={error} onRetry={reload} /> : data.viewers.length === 0
        ? <div className="empty"><h2>No viewers known by name yet</h2><p>Turn on the email form or registration for a video. Anyone who fills it in will show up here.</p></div>
        : shown.length === 0 ? <p>No viewer with this name.</p> : (
          <table>
            <thead><tr><th scope="col">Viewer</th><th scope="col">Videos</th><th scope="col">Watch time</th><th scope="col">Last seen</th></tr></thead>
            <tbody>
              {shown.map((item) => (
                <tr key={item.viewer}><th scope="row"><a href={`#/viewers/${encodeURIComponent(item.viewer)}`}>{item.viewer}</a>{item.name && <small>{item.name}</small>}</th><td>{item.videos}</td><td>{formatTime(item.seconds)}</td><td>{when(item.lastSeen)}</td></tr>
              ))}
            </tbody>
          </table>
        )}
      {data && data.sessions.length > 0 && <Sessions sessions={data.sessions} />}
    </main>
  );
}

/** Which parts of a video someone has seen, from start (left) to end (right). */
function Seen({ buckets }: { buckets: string }) {
  const parts = [...buckets.matchAll(/1+/g)];
  const percent = parts.reduce((sum, part) => sum + part[0].length, 0);
  return (
    <span className="seen">
      <svg viewBox="0 0 100 10" preserveAspectRatio="none" role="img" aria-label={`Has seen ${percent}% of the video`}>
        {parts.map((part) => <rect key={part.index} x={part.index} width={part[0].length} height="10" />)}
      </svg>
      <b>{percent}%</b>
    </span>
  );
}

export function ViewerPage({ viewer }: { viewer: string }) {
  const history = useMemo(() => async (signal: AbortSignal) => {
    const [data, media] = await Promise.all([api.viewer(viewer, signal), api.media(signal)]);
    return { ...data, titles: new Map(media.map((item) => [item.id, item.title])) };
  }, [viewer]);
  const { data, error, reload } = useLoad(history);
  const [failed, setFailed] = useState<string | null>(null);
  const remove = async () => {
    if (!window.confirm(`Forget ${viewer} everywhere? You cannot undo this. The anonymous view counts stay.`)) return;
    try {
      await api.deleteViewer(viewer);
      go('viewers');
    } catch (cause) {
      setFailed(messageOf(cause));
    }
  };
  return (
    <main className="page">
      <header className="page-head">
        <a className="back" href="#/viewers" aria-label="Back to all viewers"><Icon name="back" /></a>
        <h1 className="viewer-name">{viewer}</h1>
        <button type="button" className="quiet danger" onClick={() => void remove()}>Forget this viewer</button>
      </header>
      {failed && <Notice>{failed}</Notice>}
      {!data ? <Pending error={error} onRetry={reload} /> : (
        <>
          {data.videos.length === 0 ? <p>Nothing is known about what this person watched.</p> : (
            <table className="history">
              <thead><tr><th scope="col">Video</th><th scope="col">Seen</th><th scope="col">Times</th><th scope="col">Watch time</th><th scope="col">Last seen</th></tr></thead>
              <tbody>
                {data.videos.map((item) => (
                  <tr key={item.videoId}><th scope="row">{data.titles.get(item.videoId) ?? item.title ?? item.videoId}</th><td><Seen buckets={item.buckets} /></td><td>{item.views}</td><td>{formatTime(item.seconds)}</td><td>{when(item.lastSeen)}</td></tr>
                ))}
              </tbody>
            </table>
          )}
          {data.emails.length > 0 && (
            <section aria-labelledby="forms">
              <h2 id="forms">Left an email address</h2>
              <ul>{data.emails.map((item) => <li key={item.videoId}>{data.titles.get(item.videoId) ?? item.videoId}, {when(item.createdAt)}{item.startsAt && `, for the session of ${sessionTime(item.startsAt)}`}</li>)}</ul>
            </section>
          )}
        </>
      )}
    </main>
  );
}
