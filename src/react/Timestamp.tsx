import type { ReactNode } from 'react';
import { findPlayer } from '../core/controller';

export interface TimestampProps {
  /** Seconden of "1:20". */
  time: number | string;
  /** Nodig als er meer spelers op de pagina staan. */
  videoId?: string;
  className?: string;
  children?: ReactNode;
}

/** Tekstlink die de video naar een moment laat springen. */
export function Timestamp({ time, videoId, className, children }: TimestampProps) {
  return (
    <button type="button" className={['pp-timestamp', className].filter(Boolean).join(' ')} onClick={() => findPlayer(videoId)?.jump(time)}>
      {children ?? String(time)}
    </button>
  );
}
