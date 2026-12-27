import { percentOf } from './time';

/** Tracks per percent of the video whether it was really watched; seeking does not count. */
export class WatchTracker {
  private readonly buckets = new Array<boolean>(100).fill(false);
  private lastTime: number | null = null;
  secondsWatched = 0;
  percentReached = 0;

  tick(time: number, duration: number, rate: number): void {
    const previous = this.lastTime;
    this.lastTime = time;
    this.percentReached = Math.max(this.percentReached, percentOf(time, duration));
    if (previous === null) return;
    const step = time - previous;
    // Time updates arrive several times per second; a larger jump is seeking.
    if (step <= 0 || step > 2 * Math.max(1, rate)) return;
    this.secondsWatched += step;
    // A live stream has no length, so only the watch time counts.
    if (duration <= 0) return;
    const last = Math.min(99, Math.floor(percentOf(time, duration)));
    for (let index = Math.floor(percentOf(previous, duration)); index <= last; index += 1) this.buckets[index] = true;
  }

  /** Call on pause or seek, so the jump does not count as watch time. */
  break(): void {
    this.lastTime = null;
  }

  get watchedPercent(): number {
    return this.buckets.filter(Boolean).length;
  }

  serialize(): string {
    return this.buckets.map((seen) => (seen ? '1' : '0')).join('');
  }
}
