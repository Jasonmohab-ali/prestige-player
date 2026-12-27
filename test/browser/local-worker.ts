import type { Env } from '../../server/types';
import { createWorker } from '../../server/worker';

/** There is no real Stream account locally. A public video can also be requested with its own id as the token. */
const stream: NonNullable<Env['STREAM']> = {
  videos: { list: async () => [] },
  createDirectUpload: async () => { throw new Error('Uploading is not possible in the test.'); },
  video: (id) => ({
    generateToken: async () => id,
    update: async () => undefined,
    captions: { generate: async (language) => ({ language, status: 'inprogress' }) },
  }),
};
/** Audio in memory instead of in R2. */
const sounds = new Map<string, ArrayBuffer>();
const audio: NonNullable<Env['AUDIO']> = {
  put: async (key, value) => { sounds.set(key, value); },
  get: async (key, { range }) => {
    const sound = sounds.get(key);
    return sound ? { arrayBuffer: async () => sound.slice(range.offset, range.offset + range.length) } : null;
  },
  delete: async (key) => { sounds.delete(key); },
};
/** Emails land here instead of with someone. */
const outbox: unknown[] = [];
const email: NonNullable<Env['EMAIL']> = { send: async (message) => { outbox.push(message); } };
const worker = createWorker({
  authorize: (request) => {
    const viewer = request.headers.get('Cookie')?.match(/member=([^;]+)/)?.[1];
    return viewer ? { viewer: decodeURIComponent(viewer) } : false;
  },
});

export default {
  fetch: (request: Request, env: Env, context: Parameters<typeof worker.fetch>[2]) => (new URL(request.url).pathname === '/test/outbox'
    ? Response.json(outbox) : worker.fetch(request, { ...env, STREAM: stream, AUDIO: audio, EMAIL: email }, context)),
  scheduled: worker.scheduled,
};
