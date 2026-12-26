import { useEffect, useState, type FormEvent } from 'react';
import { api, messageOf, SIGNED_OUT, useLoad } from './api';
import { Icon, type IconName } from './icons';
import { NewVideo } from './NewVideo';
import { PlaylistEditorPage } from './PlaylistEditor';
import { Playlists } from './Playlists';
import { useRoute } from './route';
import { Security } from './Security';
import { SettingsPage } from './SettingsPage';
import { Stats } from './Stats';
import { StyleEditorPage } from './StyleEditor';
import { Styles } from './Styles';
import { Notice, Pending } from './ui';
import { VideoEditorPage } from './VideoEditor';
import { ViewerPage, Viewers } from './Viewers';
import { Videos } from './Videos';

const PAGES = { videos: 'Videos', playlists: 'Playlists', styles: 'Styles', security: 'Security', stats: 'Analytics', viewers: 'Viewers', settings: 'Settings' } as const;

export function App() {
  const session = useLoad(api.session);
  const { set } = session;
  useEffect(() => {
    const onSignedOut = () => set({ signedIn: false });
    window.addEventListener(SIGNED_OUT, onSignedOut);
    return () => window.removeEventListener(SIGNED_OUT, onSignedOut);
  });
  if (!session.data) return <main className="login"><Pending error={session.error} onRetry={session.reload} /></main>;
  if (!session.data.signedIn) return <Login onSignedIn={() => set({ signedIn: true })} />;
  return <Shell onSignedOut={() => set({ signedIn: false })} />;
}

function Login({ onSignedIn }: { onSignedIn: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get('password'));
    setBusy(true);
    setError(null);
    try {
      await api.signIn(password);
      onSignedIn();
    } catch (cause) {
      setError(messageOf(cause));
      setBusy(false);
    }
  };
  return (
    <main className="login">
      <span className="beam" aria-hidden="true" />
      <form onSubmit={(event) => void submit(event)}>
        <h1>Prestige Player</h1>
        <label className="field"><span>Password</span><input name="password" type="password" autoComplete="current-password" required autoFocus /></label>
        {error && <Notice>{error}</Notice>}
        <button className="primary" type="submit" disabled={busy}>{busy ? 'Signing in' : 'Sign in'}</button>
      </form>
    </main>
  );
}

function Shell({ onSignedOut }: { onSignedOut: () => void }) {
  const [page = 'videos', id] = useRoute();
  return (
    <div className="shell">
      <nav aria-label="Admin">
        <ul>
          {Object.entries(PAGES).map(([name, label]) => <li key={name}><a href={`#/${name}`} aria-current={name === page ? 'page' : undefined}><Icon name={name as IconName} />{label}</a></li>)}
        </ul>
        <button type="button" onClick={() => void api.signOut().finally(onSignedOut)}><Icon name="exit" />Sign out</button>
      </nav>
      <Page page={page} id={id} />
    </div>
  );
}

function Page({ page, id }: { page: string; id: string | undefined }) {
  if (page === 'videos') return id === undefined ? <Videos /> : id === 'new' ? <NewVideo /> : <VideoEditorPage key={id} id={id} />;
  if (page === 'styles') return id === undefined ? <Styles /> : <StyleEditorPage key={id} id={id} />;
  if (page === 'security') return <Security />;
  if (page === 'stats') return <Stats />;
  if (page === 'playlists') return id === undefined ? <Playlists /> : <PlaylistEditorPage key={id} id={id} />;
  if (page === 'viewers') return id === undefined ? <Viewers /> : <ViewerPage key={id} viewer={id} />;
  if (page === 'settings') return <SettingsPage />;
  return <main className="page"><h1>This page does not exist</h1><p><a href="#/videos">Go to your videos</a></p></main>;
}
