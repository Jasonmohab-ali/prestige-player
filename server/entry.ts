import { createWorker } from './worker';

// Private videos stay closed until this says who may watch them. See docs/cloudflare.md for an example.
export default createWorker();
