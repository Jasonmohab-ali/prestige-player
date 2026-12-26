import { useEffect, useState } from 'react';
import type { MediaItem, PresetInput, VideoStats } from '../src';

export interface Media {
  id: string;
  title: string;
  /** Alleen voor kijkers die de eigen website toelaat. */
  private: boolean;
  /** Kopieerslot. */
  protected: boolean;
  published: boolean;
  updatedAt: string;
  config: MediaItem;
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
  connections: { stream: boolean; emailWebhook: boolean };
}
export interface CollectedEmail {
  email: string;
  video_id: string;
  created_at: string;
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

/** Wordt afgevuurd als de sessie verlopen is; App toont dan het inlogscherm. */
export const SIGNED_OUT = 'prestige:uitgelogd';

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
  throw new Error(data.error ?? `De server gaf status ${response.status}.`);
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
  saveSettings: (settings: Pick<Settings, 'sites' | 'defaultStyle'>) => call<Settings>('PUT', '/api/settings', settings),
  stats: (from: string | null, signal?: AbortSignal) => call<VideoStats[]>('GET', `/api/stats${from ? `?from=${from}` : ''}`, undefined, signal),
  emails: (signal?: AbortSignal) => call<CollectedEmail[]>('GET', '/api/emails', undefined, signal),
  deleteEmail: (email: string) => call<void>('DELETE', '/api/emails', { email }),
  stream: (signal?: AbortSignal) => call<StreamItem[]>('GET', '/api/stream', undefined, signal),
  createUpload: (name: string, seconds: number) => call<{ id: string; uploadURL: string }>('POST', '/api/stream', { name, seconds }),
  uploadFile: async (file: Blob) => (await call<{ url: string }>('POST', '/api/files', file)).url,
};

/** Stuurt een video rechtstreeks naar Cloudflare en meldt de voortgang in procenten. */
export function sendVideo(url: string, file: File, onProgress: (percent: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    const body = new FormData();
    body.append('file', file);
    request.open('POST', url);
    request.upload.onprogress = (event) => { if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100)); };
    request.onload = () => (request.status < 300 ? resolve() : reject(new Error(`Cloudflare weigerde de video (status ${request.status}).`)));
    request.onerror = () => reject(new Error('De verbinding viel weg tijdens het uploaden.'));
    request.send(body);
  });
}

/** Het adres waarop een video met kopieerslot af te spelen is, ook als concept in het beheer. */
export function playable({ id, config, protected: isProtected }: Pick<Media, 'id' | 'config' | 'protected'>): MediaItem {
  if (!isProtected) return config;
  return { ...config, src: `${window.location.origin}/api/play/${id}`, poster: config.poster ?? `/poster/${id}` };
}

/** Tijdstip uit de database, in de tijdzone van de beheerder. */
export const when = (value: string) => new Date(`${value.replace(' ', 'T')}Z`).toLocaleString('nl-NL', { dateStyle: 'medium', timeStyle: 'short' });

export const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

type Loaded<T> = { data: T | null; error: string | null };

/** Haalt gegevens op bij het openen van een scherm. `load` moet buiten het component staan of vast zijn. */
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

/** Maakt van een titel een adres dat nog niet bestaat, zoals "les-1-kennismaken". */
export function freeId(title: string, taken: string[]): string {
  const base = title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'video';
  let id = base;
  for (let count = 2; taken.includes(id); count += 1) id = `${base}-${count}`;
  return id;
}
