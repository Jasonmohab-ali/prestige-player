import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import type { AnalyticsAdapter, MediaItem } from '../core/types';
import { useLabels, usePrestigeSettings } from '../react/context';
import { resolveProps } from '../react/resolve';
import { PlayerPage } from './PlayerPage';
import { Empty, PrestigePlayer, type PrestigePlayerProps } from './PrestigePlayer';
import { needsServerPage } from './provider';
import { emptyOutbox, reportFromApp } from './report';

export type RemotePlayerProps = Omit<PrestigePlayerProps, 'mediaId' | 'src'> & {
  /** Id in the admin. */
  id: string;
  /** Address of the Prestige server, for example https://video.yourdomain.com. */
  server: string;
  /** auto: the phone's own player when it can show everything, otherwise the page of the server. page: always the page. */
  show?: 'auto' | 'page';
};

interface RemoteMedia {
  id: string;
  title: string;
  config: MediaItem;
}

async function fetchMedia(url: string, headers: Record<string, string> | undefined, signal: AbortSignal): Promise<RemoteMedia> {
  const response = await fetch(url, { signal, ...(headers && { headers }) });
  const data = (await response.json().catch(() => ({}))) as RemoteMedia & { error?: string };
  if (!response.ok) throw new Error(data.error ?? `The video server returned status ${response.status}.`);
  return data;
}

/** Shows a video as configured in the admin, and reports there who watches how much. */
export function RemotePlayer(props: RemotePlayerProps): ReactElement {
  return <LoadedPlayer key={`${props.server}|${props.id}`} {...props} />;
}

function LoadedPlayer({ id, server, show = 'auto', analytics, headers, ...props }: RemotePlayerProps): ReactElement {
  const settings = usePrestigeSettings();
  const labels = useLabels(props.language);
  const base = server.replace(/\/+$/, '');
  const [media, setMedia] = useState<RemoteMedia | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  // Usually a new object with every render; a new version alone is no reason to load again.
  const latestHeaders = useRef(headers);
  useEffect(() => { latestHeaders.current = headers; });

  useEffect(() => {
    const request = new AbortController();
    fetchMedia(`${base}/api/player/${encodeURIComponent(id)}`, latestHeaders.current, request.signal).then(
      (answer) => { if (!request.signal.aborted) setMedia(answer); },
      (cause: unknown) => { if (!request.signal.aborted) setError(cause instanceof Error ? cause.message : String(cause)); },
    );
    return () => request.abort();
  }, [base, id, attempt]);

  const reports = `${base}/api/views`;
  useEffect(() => emptyOutbox(reports, () => latestHeaders.current), [reports]);
  const own = analytics ?? settings.analytics;
  const connected = useMemo((): AnalyticsAdapter[] => [reportFromApp(reports, () => latestHeaders.current), ...own], [reports, own]);

  if (error) return <Empty aspectRatio={props.aspectRatio} text={labels.errors[error] ?? error} button={labels.retry} style={props.style} onPress={() => { setError(null); setAttempt(attempt + 1); }} />;
  if (!media) return <Empty aspectRatio={props.aspectRatio} style={props.style} />;

  const playerProps: PrestigePlayerProps = { ...media.config, title: media.title, videoId: media.id, ...props };
  const resolved = resolveProps(playerProps, settings);
  if (show === 'page' || (typeof resolved !== 'string' && needsPage(resolved))) {
    const { viewer, onEvent, onFullscreen, style, aspectRatio } = playerProps;
    return (
      <PlayerPage id={id} server={base} analytics={own} {...(headers && { headers })} {...(viewer && { viewer })} {...(onEvent && { onEvent })}
        {...(onFullscreen && { onFullscreen })} {...(style && { style })} {...(aspectRatio && { aspectRatio })} />
    );
  }
  // The headers are for the Prestige server. A video that is stored elsewhere must not get them.
  const address = typeof resolved === 'string' ? '' : resolved.source.id;
  return <PrestigePlayer {...playerProps} analytics={connected} {...(headers && address.startsWith(`${base}/`) && { headers })} />;
}

/** Forms, offers and services such as YouTube only work on a web page. */
function needsPage({ props, source, config }: Exclude<ReturnType<typeof resolveProps<PrestigePlayerProps>>, string>): boolean {
  const { emailCapture, callToAction, actionBar, webinar, stickyOffer, giveaway, upsell } = config;
  return needsServerPage(source.type) || (props.overlays ?? []).length > 0
    || [emailCapture, callToAction, actionBar, webinar, stickyOffer, giveaway, upsell].some(({ enabled }) => enabled);
}
