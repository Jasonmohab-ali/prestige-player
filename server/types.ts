/** Alleen de onderdelen van Cloudflare die deze Worker gebruikt. */
export interface Statement {
  bind(...values: unknown[]): Statement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<unknown>;
}

export interface StreamVideo {
  id: string;
  thumbnail: string;
  duration: number;
  readyToStream: boolean;
  requireSignedURLs: boolean | null;
  hlsPlaybackUrl: string;
  meta: Record<string, string>;
}

export interface Env {
  DB: { prepare(sql: string): Statement };
  /** Levert de losse spelerbestanden aan de instant videopagina. */
  ASSETS?: { fetch(request: Request): Promise<Response> };
  LIMITER?: { limit(options: { key: string }): Promise<{ success: boolean }> };
  /** Strengere grens voor inlogpogingen. */
  LOGIN_LIMITER?: { limit(options: { key: string }): Promise<{ success: boolean }> };
  /** Remt het leegtrekken van een video met kopieerslot. */
  PART_LIMITER?: { limit(options: { key: string }): Promise<{ success: boolean }> };
  /** Cloudflare Stream, voor uploads, kijktokens en automatische ondertitels. */
  STREAM?: {
    video(id: string): {
      generateToken(options: { expiresAt: number }): Promise<string>;
      update(changes: { requireSignedURLs: boolean }): Promise<unknown>;
      captions: { generate(language: string): Promise<unknown> };
    };
    videos: { list(options: { limit: number }): Promise<StreamVideo[]> };
    createDirectUpload(options: { maxDurationSeconds: number; requireSignedURLs: boolean; meta: Record<string, string> }): Promise<{ id: string; uploadURL: string }>;
  };
  /** Wachtwoord van het beheer en token voor de API. */
  ADMIN_TOKEN: string;
  /** Websites die mogen meten en e-mails versturen, gescheiden door komma's. */
  ALLOWED_ORIGINS: string;
  /** Adres dat elk nieuw e-mailadres krijgt, bijvoorbeeld een Make- of n8n-webhook. */
  EMAIL_WEBHOOK?: string;
}

export interface Context {
  waitUntil(promise: Promise<unknown>): void;
}
