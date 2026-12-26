import type { ReactNode } from 'react';
import { findPlayer } from '../core/controller';

export interface TimestampProps {
  /** Seconds or "1:20". */
  time: number | string;
  /** Needed when there are several players on the page. */
  videoId?: string;
  className?: string;
  children?: ReactNode;
}

/** Text link that makes the video jump to a moment. */
export function Timestamp({ time, videoId, className, children }: TimestampProps) {
  return (
    <button type="button" className={['pp-timestamp', className].filter(Boolean).join(' ')} onClick={() => findPlayer(videoId)?.jump(time)}>
      {children ?? String(time)}
    </button>
  );
}
