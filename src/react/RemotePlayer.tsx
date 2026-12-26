import { useEffect, useMemo, useState } from 'react';
import { reportTo } from '../core/analytics';
import type { MediaItem } from '../core/types';
import { usePrestigeSettings } from './context';
import { Loader } from './Loader';
import { PrestigePlayer, type PrestigePlayerProps } from './PrestigePlayer';

export interface RemotePlayerProps extends Omit<PrestigePlayerProps, 'mediaId' | 'src'> {
  /** Id van de video in het beheer. */
  id: string;
  /** Adres van de Prestige-server, bijvoorbeeld https://video.jouwdomein.nl. */
  server: string;
}

interface RemoteMedia {
  id: string;
  title: string;
  private: boolean;
  config: MediaItem;
}

async function call<T>(url: string, init: RequestInit): Promise<T> {
  const response = await fetch(url, { credentials: 'include', ...init });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(data.error ?? `De videoserver gaf status ${response.status}.`);
  return data;
}

const post = <T,>(url: string, body: unknown) =>
  call<T>(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

/** Toont een video zoals hij in het beheer is ingesteld. Een wijziging daar is hier direct te zien. */
export function RemotePlayer(props: RemotePlayerProps) {
  return <LoadedPlayer key={`${props.server}|${props.id}`} {...props} />;
}

function LoadedPlayer({ id, server, ...props }: RemotePlayerProps) {
  const { labels } = usePrestigeSettings();
  const base = server.replace(/\/+$/, '');
  const [media, setMedia] = useState<RemoteMedia | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const analytics = useMemo(() => [reportTo(`${base}/api/views`)], [base]);

  useEffect(() => {
    const request = new AbortController();
    call<RemoteMedia>(`${base}/api/player/${encodeURIComponent(id)}`, { signal: request.signal }).then(
      (data) => { if (!request.signal.aborted) setMedia(data); },
      (cause: unknown) => { if (!request.signal.aborted) setError(cause instanceof Error ? cause.message : String(cause)); },
    );
    return () => request.abort();
  }, [base, id, attempt]);

  if (!media) {
    return (
      <div className="pp" data-skin="modern">
        <div className="pp-stage">
          {error
            ? (
              <div className="pp-modal" role="alert">
                <p className="pp-headline">{error}</p>
                <button type="button" className="pp-cta" onClick={() => { setError(null); setAttempt(attempt + 1); }}>{labels.retry}</button>
              </div>
            )
            : <Loader style={{ loader: 'ring' }} label={labels.loading} />}
        </div>
      </div>
    );
  }
  return (
    <PrestigePlayer {...media.config} title={media.title} videoId={media.id} analytics={analytics}
      onEmail={async (email, videoId) => { await post(`${base}/api/emails`, { email, videoId }); }}
      {...(media.private && { getToken: async () => (await post<{ token: string }>(`${base}/api/token/${encodeURIComponent(id)}`, {})).token })}
      {...props} />
  );
}
