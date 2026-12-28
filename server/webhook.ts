import type { Context, Env } from './types';

export type HookEvent =
  | { type: 'email'; videoId: string; email: string; name: string | null; optIn: boolean | null }
  | { type: 'registration'; videoId: string; title: string; email: string; name: string | null; startsAt: string | null; timeZone: string | null; optIn: boolean | null }
  | { type: 'start' | 'progress' | 'complete'; videoId: string; title: string | null; sessionId: string; viewer: string | null; percent: number };

const encoder = new TextEncoder();

async function sign(secret: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return [...new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(body)))].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function send(url: string, secret: string | undefined, event: HookEvent): Promise<void> {
  const body = JSON.stringify({ ...event, at: new Date().toISOString() });
  const response = await fetch(url, {
    method: 'POST', body,
    headers: { 'Content-Type': 'application/json', ...(secret && { 'X-Prestige-Signature': await sign(secret, body) }) },
  });
  if (!response.ok) console.error(`The webhook returned status ${response.status}`);
}

/** Passes events on to other software, such as an email program that tags contacts. Never holds up the viewer. */
export function notify(env: Env, context: Context, events: HookEvent[]): void {
  const { WEBHOOK_URL: url } = env;
  if (!url || events.length === 0) return;
  // One after the other, so "complete" never arrives before the progress that led to it.
  const sendAll = async () => {
    for (const event of events) await send(url, env.WEBHOOK_SECRET, event).catch((error: unknown) => console.error(error));
  };
  context.waitUntil(sendAll());
}
