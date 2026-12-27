import type { BroadcastConfig, BroadcastState, BroadcastStatus } from './types';

const STATES: BroadcastState[] = ['waiting', 'live', 'over'];

/** Milliseconds of a start given as an ISO date or a number, or null when it is neither. */
export function momentOf(value: unknown): number | null {
  const time = typeof value === 'number' ? value : typeof value === 'string' && value ? Date.parse(value) : NaN;
  return Number.isFinite(time) ? time : null;
}

/**
 * Reads the answer of a status address. Besides the player's own shape it understands the lifecycle answer
 * of a Cloudflare Stream live input, which names the video that is on air right now.
 */
export function readStatus(answer: unknown, statusUrl: string): BroadcastStatus {
  if (typeof answer !== 'object' || answer === null) throw new Error('The broadcast status is not valid.');
  const data = answer as Record<string, unknown>;
  const startsAt = momentOf(data.startsAt);
  const start = startsAt === null ? {} : { startsAt };
  if (typeof data.state === 'string' && STATES.includes(data.state as BroadcastState)) {
    return { state: data.state as BroadcastState, ...(typeof data.src === 'string' && data.src && { src: data.src }), ...start };
  }
  if (typeof data.live === 'boolean') {
    const video = typeof data.videoUID === 'string' && /^[\w-]+$/.test(data.videoUID) ? data.videoUID : null;
    if (!data.live || !video) return { state: 'waiting', ...start };
    return { state: 'live', src: `${new URL(statusUrl, window.location.href).origin}/${video}/manifest/video.m3u8`, ...start };
  }
  throw new Error('The broadcast status is not valid.');
}

export async function fetchStatus(statusUrl: string, signal: AbortSignal): Promise<BroadcastStatus> {
  const response = await fetch(statusUrl, { signal, cache: 'no-store' });
  if (!response.ok) throw new Error(`The broadcast status returned ${response.status}.`);
  return readStatus(await response.json(), statusUrl);
}

/**
 * What the viewer sees. A status that says "not on air" does not know whether the broadcast still has to begin,
 * paused, or ended; the planned end and whether there was picture before decide that.
 */
export function broadcastPhase(status: BroadcastStatus | null, settings: Pick<BroadcastConfig, 'startsAt' | 'endsAt'>, wasLive: boolean, now: number): BroadcastState | 'paused' {
  const end = momentOf(settings.endsAt);
  if (status?.state === 'live' || status?.state === 'over') return status.state;
  if (end !== null && now >= end) return 'over';
  return wasLive ? 'paused' : 'waiting';
}
