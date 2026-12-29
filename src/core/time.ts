/** Converts 80, "80", "1:20" or "1:02:03" to seconds. Returns null for unreadable input. */
export function parseTime(value: number | string): number | null {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? value : null;
  const parts = value.trim().replace(',', '.').split(':');
  if (parts.length > 3 || parts.some((part) => !/^\d+(\.\d+)?$/.test(part))) return null;
  return parts.reduce((total, part) => total * 60 + Number(part), 0);
}

export function formatTime(seconds: number): string {
  const total = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = String(total % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`;
}

export function percentOf(time: number, duration: number): number {
  return duration > 0 ? Math.min(100, Math.max(0, (time / duration) * 100)) : 0;
}

/** The time next to the timeline. */
export function shownTime(time: number, duration: number, display: 'elapsed' | 'remaining'): string {
  if (duration === 0) return formatTime(time);
  return display === 'remaining' ? `-${formatTime(Math.max(0, duration - time))}` : `${formatTime(Math.min(time, duration))} / ${formatTime(duration)}`;
}

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

/** Someone who may not skip ahead cannot play faster than normal either. */
export const speedsFor = (noSkipAhead: boolean) => (noSkipAhead ? SPEEDS.filter((speed) => speed <= 1) : SPEEDS);
