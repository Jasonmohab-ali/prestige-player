import { percentOf } from './time';

/** Houdt per procent van de video bij of het echt bekeken is; spoelen telt niet mee. */
export class WatchTracker {
  private readonly buckets = new Array<boolean>(100).fill(false);
  private lastTime: number | null = null;
  secondsWatched = 0;
  percentReached = 0;

  tick(time: number, duration: number, rate: number): void {
    const previous = this.lastTime;
    this.lastTime = time;
    if (duration <= 0) return;
    this.percentReached = Math.max(this.percentReached, percentOf(time, duration));
    if (previous === null) return;
    const step = time - previous;
    // Tijdmeldingen komen meerdere keren per seconde; een grotere sprong is spoelen.
    if (step <= 0 || step > 2 * Math.max(1, rate)) return;
    this.secondsWatched += step;
    const last = Math.min(99, Math.floor(percentOf(time, duration)));
    for (let index = Math.floor(percentOf(previous, duration)); index <= last; index += 1) this.buckets[index] = true;
  }

  /** Aanroepen bij pauze of spoelen, zodat de sprong niet als kijktijd telt. */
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
