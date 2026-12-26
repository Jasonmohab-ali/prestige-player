import { useState } from 'react';
import { api, messageOf, useLoad } from './api';
import { Notice, Pending } from './ui';

const when = (value: string) => new Date(`${value.replace(' ', 'T')}Z`).toLocaleString('nl-NL', { dateStyle: 'medium', timeStyle: 'short' });
const load = async (signal: AbortSignal) => {
  const [emails, media] = await Promise.all([api.emails(signal), api.media(signal)]);
  return { emails, titles: new Map(media.map((item) => [item.id, item.title])) };
};

export function Emails() {
  const { data, error, reload, set } = useLoad(load);
  const [failed, setFailed] = useState<string | null>(null);
  const remove = async (email: string) => {
    if (!data || !window.confirm(`${email} overal verwijderen? Dit kun je niet terugdraaien.`)) return;
    try {
      await api.deleteEmail(email);
      set({ ...data, emails: data.emails.filter((item) => item.email !== email) });
      setFailed(null);
    } catch (cause) {
      setFailed(messageOf(cause));
    }
  };
  return (
    <main className="page">
      <header className="page-head"><h1>E-mailadressen</h1>{data && data.emails.length > 0 && <a className="primary" href="/api/emails.csv" download>Downloaden als CSV</a>}</header>
      {failed && <Notice>{failed}</Notice>}
      {!data ? <Pending error={error} onRetry={reload} /> : data.emails.length === 0
        ? <div className="empty"><h2>Nog geen e-mailadressen</h2><p>Zet bij een video het e-mailformulier aan. Wie zijn adres invult, komt hier te staan.</p></div>
        : (
          <table>
            <thead><tr><th scope="col">E-mailadres</th><th scope="col">Video</th><th scope="col">Ontvangen</th><th scope="col"><span className="pp-sr">Acties</span></th></tr></thead>
            <tbody>
              {data.emails.map((item) => (
                <tr key={`${item.email} ${item.video_id}`}><th scope="row">{item.email}</th><td>{data.titles.get(item.video_id) ?? item.video_id}</td><td>{when(item.created_at)}</td>
                  <td><button type="button" className="quiet danger" aria-label={`${item.email} verwijderen`} onClick={() => void remove(item.email)}>Verwijderen</button></td></tr>
              ))}
            </tbody>
          </table>
        )}
    </main>
  );
}
