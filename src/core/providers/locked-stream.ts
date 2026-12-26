import type { Loader, LoaderCallbacks, LoaderConfiguration, LoaderContext, LoaderStats } from 'hls.js';

/** Vernieuwt ruim voor het verlopen, zodat een traag stukje niet halverwege wordt geweigerd. */
const RENEW_MARGIN = 60_000;
const TIMEOUT = 20_000;

interface Ticket {
  ticket: string;
  manifest: string;
  mark: string;
  key: CryptoKey;
  renewAt: number;
}

export interface LockedStream {
  manifest: string;
  mark: string;
  loader: new () => Loader<LoaderContext>;
}

class LoadFailure extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

const toText = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const toBytes = (text: string) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (character) => character.charCodeAt(0));

async function post(url: string, body: unknown, signal?: AbortSignal): Promise<Response> {
  const response = await fetch(url, {
    method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), ...(signal && { signal }),
  });
  if (response.ok) return response;
  const { error } = (await response.json().catch(() => ({}))) as { error?: string };
  throw new LoadFailure(response.status, error ?? 'De video kon niet worden geladen.');
}

/** De sleutel is niet uit te lezen, ook niet door scripts op de pagina. */
async function requestTicket(url: string, previous?: string): Promise<Ticket> {
  const algorithm = { name: 'ECDH', namedCurve: 'P-256' } as const;
  const pair = await crypto.subtle.generateKey(algorithm, false, ['deriveKey']);
  const own = toText(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)));
  const answer = (await (await post(url, { key: own, ...(previous && { ticket: previous }) })).json()) as { ticket: string; key: string; manifest: string; mark: string; seconds: number };
  const theirs = await crypto.subtle.importKey('raw', toBytes(answer.key), algorithm, false, []);
  const key = await crypto.subtle.deriveKey({ name: 'ECDH', public: theirs }, pair.privateKey, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  return { ticket: answer.ticket, manifest: answer.manifest, mark: answer.mark, key, renewAt: Date.now() + answer.seconds * 1000 - RENEW_MARGIN };
}

/** Opent een video met kopieerslot. Het adres eindigt op /api/play/<id>. */
export async function openLockedStream(url: string): Promise<LockedStream> {
  const partUrl = new URL('../part', url).href;
  let current = await requestTicket(url);
  let renewal: Promise<Ticket> | null = null;
  const valid = async () => {
    if (Date.now() < current.renewAt) return current;
    renewal ??= requestTicket(url, current.ticket).finally(() => { renewal = null; });
    current = await renewal;
    return current;
  };

  const read = async (context: LoaderContext, signal: AbortSignal, onResponse: () => void): Promise<ArrayBuffer> => {
    const { ticket, key } = await valid();
    const range = context.rangeEnd ? `bytes=${context.rangeStart ?? 0}-${context.rangeEnd - 1}` : undefined;
    const response = await post(partUrl, { ticket, part: context.url.split('/').pop(), ...(range && { range }) }, signal);
    onResponse();
    const data = await response.arrayBuffer();
    return crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.slice(0, 12) }, key, data.slice(12));
  };

  class LockedLoader implements Loader<LoaderContext> {
    context: LoaderContext | null = null;
    stats: LoaderStats = {
      aborted: false, loaded: 0, retry: 0, total: 0, chunkCount: 0, bwEstimate: 0,
      loading: { start: 0, first: 0, end: 0 }, parsing: { start: 0, end: 0 }, buffering: { start: 0, first: 0, end: 0 },
    };
    private readonly request = new AbortController();

    load(context: LoaderContext, _config: LoaderConfiguration, callbacks: LoaderCallbacks<LoaderContext>): void {
      const { stats } = this;
      const { signal } = this.request;
      this.context = context;
      stats.loading.start = performance.now();
      const timer = window.setTimeout(() => {
        this.request.abort();
        callbacks.onTimeout(stats, context, null);
      }, TIMEOUT);
      read(context, signal, () => { stats.loading.first = performance.now(); }).then((data) => {
        if (signal.aborted) return;
        stats.loading.end = performance.now();
        stats.loaded = stats.total = data.byteLength;
        const text = context.responseType === 'arraybuffer' ? null : new TextDecoder().decode(data);
        callbacks.onSuccess({ url: context.url, data: text ?? data, code: 200 }, stats, context, null);
      }).catch((error: unknown) => {
        if (signal.aborted) return;
        const code = error instanceof LoadFailure ? error.status : 0;
        callbacks.onError({ code, text: error instanceof Error ? error.message : String(error) }, context, null, stats);
      }).finally(() => window.clearTimeout(timer));
    }
    abort(): void {
      this.stats.aborted = true;
      this.request.abort();
      if (this.context) this.context = null;
    }
    destroy(): void {
      this.abort();
    }
  }

  return { manifest: current.manifest, mark: current.mark, loader: LockedLoader };
}
