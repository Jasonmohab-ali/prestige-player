import type { Viewer } from './types';

/** Fills in {email}, {name}, {id}, {date} and {domain}. Unknown details are left out. */
export function fillTemplate(template: string, viewer: Viewer | undefined, now = new Date()): string {
  const values: Record<string, string | undefined> = {
    email: viewer?.email,
    name: viewer?.name,
    id: viewer?.id,
    date: now.toLocaleDateString(),
    domain: window.location.hostname,
  };
  return template.replace(/\{(email|name|id|date|domain)\}/g, (_, key: string) => values[key] ?? '').trim();
}
