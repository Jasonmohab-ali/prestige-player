import type { OverlayPosition, Viewer, WatermarkConfig } from './types';

const CORNERS = ['top-left', 'top-right', 'bottom-right', 'bottom-left'] as const satisfies OverlayPosition[];

/** With "alternate" the watermark keeps moving to another corner. */
export function watermarkPlace({ position, interval }: WatermarkConfig, time: number): OverlayPosition {
  return position === 'alternate' ? CORNERS[Math.floor(time / Math.max(1, interval)) % CORNERS.length]! : position;
}

/** Fills in {email}, {name}, {id}, {date} and {domain}. Unknown details are left out. */
export function fillTemplate(template: string, viewer: Viewer | undefined, now = new Date()): string {
  const values: Record<string, string | undefined> = {
    email: viewer?.email,
    name: viewer?.name,
    id: viewer?.id,
    date: now.toLocaleDateString(),
    // An app has no address.
    domain: globalThis.location?.hostname,
  };
  return template.replace(/\{(email|name|id|date|domain)\}/g, (_, key: string) => values[key] ?? '').trim();
}
