import { useEffect, useState } from 'react';
import type { MailInput, MailKind } from '../server/mail-text';
import { storedAudioId, type Language, type MediaItem, type PresetInput, type VideoStats, type ViewPlatform } from '../src';

export interface Media {
  id: string;
  title: string;
  /** Only for viewers your own website lets in. */
  private: boolean;
  /** Copy lock. */
  protected: boolean;
  published: boolean;
  updatedAt: string;
  config: MediaItem & { mails?: MailInput };
}
export interface MailCount {
  kind: MailKind;
  status: 'sent' | 'failed' | 'retry';
  error: string | null;
  count: number;
}
export interface SavedStyle {
  id: string;
  name: string;
  updatedAt: string;
  config: PresetInput;
}
export interface Settings {
  sites: string[];
  defaultStyle: string | null;
  language: Language;
  /** Keep what each recognized viewer watched. */
  trackViewers: boolean;
  /** Sender of the emails around a webinar. */
  mail: { name: string; address: string; replyTo: string };
  /** Measurement on the shareable pages. */
  tags: { measurementId: string; pixelId: string; privacyUrl: string };
  connections: { stream: boolean; audio: boolean; webhook: boolean; email: boolean };
}
/** Views on one day, per platform. Days without views are not in the list. */
export type DayViews = { day: string } & Record<ViewPlatform, number>;

export interface Viewer {
  viewer: string;
  videos: number;
  seconds: number;
  lastSeen: string;
  /** Filled in the email form or registered for a webinar. */
  email: boolean;
  name: string | null;
}
export interface ViewerHistory {
  viewer: string;
  /** `buckets` has a 1 for each percent of the video this person has seen. */
  videos: Array<{ videoId: string; title: string | null; views: number; seconds: number; buckets: string; lastSeen: string }>;
  emails: Array<{ videoId: string; createdAt: string; startsAt: string | null }>;
}
/** One start time of a webinar. */
export interface WebinarSession {
  videoId: string;
  title: string | null;
  startsAt: string;
  registered: number;
}
export interface SavedPlaylist {
  id: string;
  title: string;
  published: boolean;
  updatedAt: string;
  config: { items: string[]; autoAdvance: boolean; countdown: number };
}
export interface PlayRecord {
  code: string;
  viewer: string | null;
  created_at: string;
  title: string | null;
}
export interface StreamItem {
  id: string;
  name: string;
  thumbnail: string;
  duration: number;
  ready: boolean;
  src: string;
  private: boolean;
}

/** Fired when the session has expired; App then shows the sign-in screen. */
export const SIGNED_OUT = 'prestige:signed-out';

async function call<T>(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const raw = body instanceof Blob;
  const response = await fetch(path, {
    method,
    ...(signal && { signal }),
    ...(body !== undefined && { body: raw ? body : JSON.stringify(body), headers: { 'Content-Type': raw ? body.type : 'application/json' } }),
  });
  if (response.status === 204) return undefined as T;
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (response.ok) return data;
  if (response.status === 401 && path !== '/api/login') window.dispatchEvent(new Event(SIGNED_OUT));
  throw new Error(data.error ?? `The server returned status ${response.status}.`);
}

const path = (area: string, id: string) => `/api/${area}/${encodeURIComponent(id)}`;

export const api = {
  session: (signal?: AbortSignal) => call<{ signedIn: boolean }>('GET', '/api/session', undefined, signal),
  signIn: (password: string) => call<void>('POST', '/api/login', { password }),
  signOut: () => call<void>('POST', '/api/logout'),
  media: (signal?: AbortSignal) => call<Media[]>('GET', '/api/media', undefined, signal),
  saveMedia: ({ id, title, config, published, private: isPrivate, protected: isProtected }: Omit<Media, 'updatedAt'>) =>
    call<Media>('PUT', path('media', id), { title, config, published, private: isPrivate, protected: isProtected }),
  deleteMedia: (id: string) => call<void>('DELETE', path('media', id)),
  findPlay: (code: string) => call<PlayRecord>('GET', path('plays', code)),
  createCaptions: (id: string, language: string) => call<void>('POST', path('captions', id), { language }),
  styles: (signal?: AbortSignal) => call<SavedStyle[]>('GET', '/api/styles', undefined, signal),
  saveStyle: ({ id, name, config }: Omit<SavedStyle, 'updatedAt'>) => call<SavedStyle>('PUT', path('styles', id), { name, config }),
  deleteStyle: (id: string) => call<void>('DELETE', path('styles', id)),
  settings: (signal?: AbortSignal) => call<Settings>('GET', '/api/settings', undefined, signal),
  saveSettings: ({ connections: _connections, ...settings }: Settings | (Omit<Settings, 'connections'> & { connections?: undefined })) => call<Settings>('PUT', '/api/settings', settings),
  stats: (from: string | null, platform: ViewPlatform | null, signal?: AbortSignal) => call<VideoStats[]>('GET', `/api/stats?${new URLSearchParams({ ...(from && { from }), ...(platform && { platform }) })}`, undefined, signal),
  days: (from: string | null, signal?: AbortSignal) => call<DayViews[]>('GET', `/api/stats/days${from ? `?from=${from}` : ''}`, undefined, signal),
  viewers: (signal?: AbortSignal) => call<Viewer[]>('GET', '/api/viewers', undefined, signal),
  sessions: (signal?: AbortSignal) => call<WebinarSession[]>('GET', '/api/sessions', undefined, signal),
  viewer: (viewer: string, signal?: AbortSignal) => call<ViewerHistory>('GET', `/api/viewers?viewer=${encodeURIComponent(viewer)}`, undefined, signal),
  deleteViewer: (viewer: string) => call<void>('DELETE', '/api/viewers', { viewer }),
  playlists: (signal?: AbortSignal) => call<SavedPlaylist[]>('GET', '/api/playlists', undefined, signal),
  savePlaylist: ({ id, title, published, config }: Omit<SavedPlaylist, 'updatedAt'>) => call<SavedPlaylist>('PUT', path('playlists', id), { title, published, config }),
  deletePlaylist: (id: string) => call<void>('DELETE', path('playlists', id)),
  uploadAudio: async (file: File) => (await call<{ url: string }>('POST', `/api/audio?name=${encodeURIComponent(file.name)}`, file)).url,
  stream: (signal?: AbortSignal) => call<StreamItem[]>('GET', '/api/stream', undefined, signal),
  createUpload: (name: string, seconds: number) => call<{ id: string; uploadURL: string }>('POST', '/api/stream', { name, seconds }),
  uploadFile: async (file: Blob, name = '') => (await call<{ url: string }>('POST', `/api/files?name=${encodeURIComponent(name)}`, file)).url,
  mails: (id: string, signal?: AbortSignal) => call<MailCount[]>('GET', path('mails', id), undefined, signal),
  testMail: (id: string, kind: MailKind, to: string) => call<void>('POST', path('mails', id), { kind, to }),
};

/** Sends a video straight to Cloudflare and reports progress in percent. */
export function sendVideo(url: string, file: File, onProgress: (percent: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    const body = new FormData();
    body.append('file', file);
    request.open('POST', url);
    request.upload.onprogress = (event) => { if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100)); };
    request.onload = () => (request.status < 300 ? resolve() : reject(new Error(`Cloudflare refused the video (status ${request.status}).`)));
    request.onerror = () => reject(new Error('The connection was lost during the upload.'));
    request.send(body);
  });
}

/** The address where a video with a copy lock can be played, also as a draft in the admin. */
export function playable({ id, config, protected: isProtected }: Pick<Media, 'id' | 'config' | 'protected'>): MediaItem {
  if (!isProtected) return config;
  const src = `${window.location.origin}/api/play/${id}`;
  return storedAudioId(config.src) ? { ...config, src, audio: true } : { ...config, src, poster: config.poster ?? `/poster/${id}` };
}

/** Timestamp from the database, in the admin's time zone. */
export const when = (value: string) => new Date(`${value.replace(' ', 'T')}Z`).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' });

export const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

type Loaded<T> = { data: T | null; error: string | null };

/** Loads data when a screen opens. `load` must live outside the component or be stable. */
export function useLoad<T>(load: (signal: AbortSignal) => Promise<T>): Loaded<T> & { set: (data: T) => void; reload: () => void } {
  const [state, setState] = useState<Loaded<T>>({ data: null, error: null });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const request = new AbortController();
    load(request.signal).then(
      (data) => { if (!request.signal.aborted) setState({ data, error: null }); },
      (error: unknown) => { if (!request.signal.aborted) setState({ data: null, error: messageOf(error) }); },
    );
    return () => request.abort();
  }, [load, attempt]);
  return { ...state, set: (data) => setState({ data, error: null }), reload: () => { setState({ data: null, error: null }); setAttempt(attempt + 1); } };
}

/** Turns a title into an address that does not exist yet, such as "lesson-1-introduction". */
export function freeId(title: string, taken: string[]): string {
  const base = title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'video';
  let id = base;
  for (let count = 2; taken.includes(id); count += 1) id = `${base}-${count}`;
  return id;
}
