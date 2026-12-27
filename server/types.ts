/** Only the parts of Cloudflare this Worker uses. */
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
  /** Serves the standalone player files to the instant video page. */
  ASSETS?: { fetch(request: Request): Promise<Response> };
  LIMITER?: { limit(options: { key: string }): Promise<{ success: boolean }> };
  /** Stricter limit for sign-in attempts. */
  LOGIN_LIMITER?: { limit(options: { key: string }): Promise<{ success: boolean }> };
  /** Slows down draining a video with a copy lock. */
  PART_LIMITER?: { limit(options: { key: string }): Promise<{ success: boolean }> };
  /** Cloudflare Stream, for uploads, viewing tokens and automatic captions. */
  STREAM?: {
    video(id: string): {
      generateToken(options: { expiresAt: number }): Promise<string>;
      update(changes: { requireSignedURLs: boolean }): Promise<unknown>;
      captions: { generate(language: string): Promise<unknown> };
    };
    videos: { list(options: { limit: number }): Promise<StreamVideo[]> };
    createDirectUpload(options: { maxDurationSeconds: number; requireSignedURLs: boolean; meta: Record<string, string> }): Promise<{ id: string; uploadURL: string }>;
  };
  /** R2 bucket for audio with a copy lock. */
  AUDIO?: {
    put(key: string, value: ArrayBuffer): Promise<unknown>;
    get(key: string, options: { range: { offset: number; length: number } }): Promise<{ arrayBuffer(): Promise<ArrayBuffer> } | null>;
    delete(key: string): Promise<unknown>;
  };
  /** Cloudflare Email Service, for the emails around a webinar. */
  EMAIL?: {
    send(message: { to: string; from: { email: string; name: string }; replyTo?: string; subject: string; html: string; text: string; headers: Record<string, string> }): Promise<unknown>;
  };
  /** Password of the admin and token for the API. */
  ADMIN_TOKEN: string;
  /** Websites allowed to report views and send emails, separated by commas. */
  ALLOWED_ORIGINS: string;
  /** Address that receives every new email address and how far people watch, for example in Make, Zapier or n8n. */
  WEBHOOK_URL?: string;
  /** Signs every message to WEBHOOK_URL, so the receiver can check that it came from here. */
  WEBHOOK_SECRET?: string;
}

export interface Context {
  waitUntil(promise: Promise<unknown>): void;
}
