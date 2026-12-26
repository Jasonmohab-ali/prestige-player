import type { Env } from '../../server/types';
import { createWorker } from '../../server/worker';

/** Lokaal bestaat er geen echt Stream-account. Een openbare video laat zich ook met zijn eigen id als token opvragen. */
const stream: NonNullable<Env['STREAM']> = {
  videos: { list: async () => [] },
  createDirectUpload: async () => { throw new Error('Uploaden kan niet in de test.'); },
  video: (id) => ({
    generateToken: async () => id,
    update: async () => undefined,
    captions: { generate: async (language) => ({ language, status: 'inprogress' }) },
  }),
};
const worker = createWorker({
  authorize: (request) => {
    const viewer = request.headers.get('Cookie')?.match(/lid=([^;]+)/)?.[1];
    return viewer ? { viewer: decodeURIComponent(viewer) } : false;
  },
});

export default { fetch: (request: Request, env: Env, context: Parameters<typeof worker.fetch>[2]) => worker.fetch(request, { ...env, STREAM: stream }, context) };
