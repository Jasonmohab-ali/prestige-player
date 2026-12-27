import { saveRegistration } from './storage';

/** Part of the personal link in an email about a webinar. */
export const SEAT = 'pp-seat';

const claims = new Map<string, Promise<void>>();

async function claim(server: string, token: string): Promise<void> {
  const response = await fetch(`${server}/api/seat/${encodeURIComponent(token)}`);
  if (!response.ok) return;
  const { videoId, ...registration } = (await response.json()) as { videoId: string; email: string; name?: string; startsAt?: string; timeZone?: string };
  saveRegistration(videoId, registration);
}

/** Someone who opens the link from an email is registered on this device too, for the same session. */
export function claimSeat(server: string): Promise<void> {
  const url = new URL(window.location.href);
  const token = url.searchParams.get(SEAT);
  if (token) {
    // The link belongs to one person, so it should not stay in the address someone copies.
    url.searchParams.delete(SEAT);
    window.history.replaceState(window.history.state, '', url);
    // Without an answer people see the registration form, as on any other device.
    claims.set(server, claim(server, token).catch((error: unknown) => console.error('Prestige Player:', error)));
  }
  return claims.get(server) ?? Promise.resolve();
}
