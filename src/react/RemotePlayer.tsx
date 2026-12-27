import type { MediaItem } from '../core/types';
import { PrestigePlayer, type PrestigePlayerProps } from './PrestigePlayer';
import { RemotePending, useRemote, type RemoteAddress } from './remote';

export type RemotePlayerProps = RemoteAddress & Omit<PrestigePlayerProps, 'mediaId' | 'src'>;

export interface RemoteMedia {
  id: string;
  title: string;
  config: MediaItem;
}

/** Shows a video as configured in the admin. A change there is visible here right away. */
export function RemotePlayer(props: RemotePlayerProps) {
  return <LoadedPlayer key={`${props.server}|${props.id}`} {...props} />;
}

function LoadedPlayer({ id, server, analytics, ...props }: RemotePlayerProps) {
  const { data: media, error, connections, retry } = useRemote<RemoteMedia>({ id, server }, 'player', analytics);
  if (!media) return <RemotePending error={error} language={props.language} onRetry={retry} />;
  return <PrestigePlayer {...media.config} title={media.title} videoId={media.id} {...connections} {...props} />;
}
