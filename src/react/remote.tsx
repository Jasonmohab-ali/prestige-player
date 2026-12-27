import { useEffect, useMemo, useState } from 'react';
import { reportTo } from '../core/analytics';
import { claimSeat } from '../core/seat';
import type { AnalyticsAdapter, Language } from '../core/types';
import { useLabels, usePrestigeSettings } from './context';
import { Loader } from './Loader';
import type { PrestigePlayerProps } from './PrestigePlayer';

export interface RemoteAddress {
  /** Id in the admin. */
  id: string;
  /** Address of the Prestige server, for example https://video.yourdomain.com. */
  server: string;
}

async function call<T>(url: string, init: RequestInit): Promise<T> {
  const response = await fetch(url, { credentials: 'include', ...init });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(data.error ?? `The video server returned status ${response.status}.`);
  return data;
}

const post = <T,>(url: string, body: unknown) =>
  call<T>(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

/** Fetches something from the admin and gives the player its connections for analytics and email addresses. Your own analytics come on top. */
export function useRemote<T>({ id, server }: RemoteAddress, area: string, own?: AnalyticsAdapter[]) {
  const shared = usePrestigeSettings().analytics;
  const base = server.replace(/\/+$/, '');
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const connections = useMemo((): Pick<PrestigePlayerProps, 'analytics' | 'onEmail' | 'onQuestion'> => ({
    analytics: [reportTo(`${base}/api/views`, 'include'), ...(own ?? shared)],
    onEmail: async (email, videoId, details) => { await post(`${base}/api/emails`, { ...details, email, videoId, page: window.location.href }); },
    onQuestion: async (question) => { await post(`${base}/api/questions`, question); },
  }), [base, own, shared]);

  useEffect(() => {
    const request = new AbortController();
    // A link from an email registers first, because the player reads the registration when it starts.
    claimSeat(base).then(() => call<T>(`${base}/api/${area}/${encodeURIComponent(id)}`, { signal: request.signal })).then(
      (answer) => { if (!request.signal.aborted) setData(answer); },
      (cause: unknown) => { if (!request.signal.aborted) setError(cause instanceof Error ? cause.message : String(cause)); },
    );
    return () => request.abort();
  }, [base, area, id, attempt]);

  return { data, error, connections, retry: () => { setError(null); setAttempt(attempt + 1); } };
}

/** What stands in the player's place until the data has arrived. */
export function RemotePending({ error, language, onRetry }: { error: string | null; language: Language | undefined; onRetry: () => void }) {
  const labels = useLabels(language);
  return (
    <div className="pp" data-skin="modern">
      <div className="pp-stage">
        {error
          ? (
            <div className="pp-modal" role="alert">
              <p className="pp-headline">{labels.errors[error] ?? error}</p>
              <button type="button" className="pp-cta" onClick={onRetry}>{labels.retry}</button>
            </div>
          )
          : <Loader style={{ loader: 'ring' }} label={labels.loading} />}
      </div>
    </div>
  );
}
