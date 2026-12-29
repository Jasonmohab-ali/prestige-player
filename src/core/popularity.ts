/** Below this difference between the busiest and the quietest part the graph says nothing. */
const FLAT = 0.05;
/** Even the quietest part keeps some height, so the graph does not look broken there. */
const FLOOR = 0.12;

/** Evens out single peaks by averaging every part with its neighbors. */
function smooth(values: number[]): number[] {
  return values.map((_, index) => {
    const near = values.slice(Math.max(0, index - 1), index + 2);
    return near.reduce((sum, value) => sum + value, 0) / near.length;
  });
}

/** Height of every part between 0 and 1, or null when there is nothing worth showing. */
export function popularityLevels(values: number[] | undefined): number[] | null {
  if (!values || values.length < 3 || values.some((value) => !Number.isFinite(value) || value < 0)) return null;
  const even = smooth(values);
  const highest = Math.max(...even);
  const lowest = Math.min(...even);
  if (highest <= 0 || (highest - lowest) / highest < FLAT) return null;
  return even.map((value) => FLOOR + (1 - FLOOR) * ((value - lowest) / (highest - lowest)));
}

/** Filled curve through the levels, for a viewBox of 1000 by 100. */
export function popularityPath(levels: number[]): string {
  const points = levels.map((level, index) => [((index + 0.5) / levels.length) * 1000, 100 - level * 100] as const);
  const round = (value: number) => Math.round(value * 10) / 10;
  const first = points[0]!;
  const last = points.at(-1)!;
  // Every point pulls the line toward it, and the line itself goes through the middle between two points.
  const curves = points.slice(0, -1).map(([x, y], index) => {
    const [nextX, nextY] = points[index + 1]!;
    return `Q${round(x)} ${round(y)} ${round((x + nextX) / 2)} ${round((y + nextY) / 2)}`;
  });
  return `M0 100V${round(first[1])}${curves.join('')}Q${round(last[0])} ${round(last[1])} 1000 ${round(last[1])}V100Z`;
}
