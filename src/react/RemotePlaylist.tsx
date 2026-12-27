import { useMemo } from 'react';
import type { AnalyticsAdapter, Language } from '../core/types';
import { Playlist, type PlaylistProps } from './Playlist';
import { RemotePending, useRemote, type RemoteAddress } from './remote';
import type { RemoteMedia } from './RemotePlayer';

export type RemotePlaylistProps = RemoteAddress & Omit<PlaylistProps, 'items'> & {
  /** Where viewing behavior goes besides the admin, such as googleAnalytics(). */
  analytics?: AnalyticsAdapter[];
};

interface RemoteList {
  title: string;
  autoAdvance: boolean;
  countdown: number;
  language: Language;
  items: RemoteMedia[];
}

/** Shows a playlist as put together in the admin. */
export function RemotePlaylist(props: RemotePlaylistProps) {
  return <LoadedPlaylist key={`${props.server}|${props.id}`} {...props} />;
}

function LoadedPlaylist({ id, server, analytics, ...props }: RemotePlaylistProps) {
  const { data, error, connections, retry } = useRemote<RemoteList>({ id, server }, 'playlist', analytics);
  const items = useMemo(
    () => (data?.items ?? []).map((item) => ({ ...item.config, id: item.id, title: item.title, videoId: item.id, ...connections })),
    [data, connections],
  );
  if (!data) return <RemotePending error={error} language={props.language} onRetry={retry} />;
  return <Playlist items={items} heading={data.title} language={data.language} autoAdvance={data.autoAdvance} transitionDuration={data.countdown} {...props} />;
}
