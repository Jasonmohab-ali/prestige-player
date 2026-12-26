import { api, useLoad, when } from './api';
import { Pending, Status } from './ui';

export function Playlists() {
  const { data, error, reload } = useLoad(api.playlists);
  return (
    <main className="page">
      <header className="page-head"><h1>Playlists</h1><a className="primary" href="#/playlists/new">New playlist</a></header>
      {!data ? <Pending error={error} onRetry={reload} /> : data.length === 0
        ? <div className="empty"><h2>No playlists yet</h2><p>Put videos in a fixed order, such as the lessons of a course. The next one starts by itself.</p><a className="primary" href="#/playlists/new">Make your first playlist</a></div>
        : (
          <table>
            <thead><tr><th scope="col">Playlist</th><th scope="col">Videos</th><th scope="col">Changed</th><th scope="col">Status</th></tr></thead>
            <tbody>
              {data.map((list) => (
                <tr key={list.id}><th scope="row"><a href={`#/playlists/${list.id}`}>{list.title}</a></th><td>{list.config.items.length}</td><td>{when(list.updatedAt)}</td><td><Status published={list.published} /></td></tr>
              ))}
            </tbody>
          </table>
        )}
    </main>
  );
}
