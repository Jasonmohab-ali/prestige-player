import { HttpError, json, readJson } from './http';
import { findMedia } from './library';
import type { Env } from './types';
import { csvCell, EMAIL, ID } from './viewers';

const MAX_QUESTION = 1000;
const DAY = 86_400;

interface QuestionRow {
  id: number;
  video_id: string;
  question: string;
  name: string | null;
  email: string | null;
  at: number | null;
  created_at: string;
}

/** Stores a question a viewer sent during a broadcast. Only for a video that exists, so the table cannot be filled at random. */
export async function saveQuestion(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  const question = typeof body.question === 'string' ? body.question.trim() : '';
  if (!question || question.length > MAX_QUESTION) throw new HttpError(400, 'Provide a question of at most 1000 characters.');
  if (typeof body.videoId !== 'string' || !ID.test(body.videoId) || !(await findMedia(env, body.videoId))) throw new HttpError(404, 'Video not found.');
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) || null : null;
  const email = typeof body.email === 'string' && EMAIL.test(body.email.trim()) ? body.email.trim().toLowerCase() : null;
  const at = typeof body.at === 'number' && Number.isFinite(body.at) && body.at >= 0 && body.at < DAY ? Math.round(body.at) : null;
  const page = typeof body.page === 'string' && /^https?:\/\//.test(body.page) ? body.page.slice(0, 500) : null;
  await env.DB.prepare('INSERT INTO questions (video_id, question, name, email, at, page) VALUES (?1, ?2, ?3, ?4, ?5, ?6)')
    .bind(body.videoId, question, name, email, at, page).run();
  return json({ ok: true });
}

/** The questions of one video or of all, newest first. `at` is the number of seconds since the planned start. */
export async function readQuestions(env: Env, url: URL, asCsv: boolean): Promise<Response> {
  const videoId = url.searchParams.get('videoId');
  const statement = videoId
    ? env.DB.prepare('SELECT id, video_id, question, name, email, at, created_at FROM questions WHERE video_id = ?1 ORDER BY created_at DESC, id DESC LIMIT 5000').bind(videoId)
    : env.DB.prepare('SELECT id, video_id, question, name, email, at, created_at FROM questions ORDER BY created_at DESC, id DESC LIMIT 5000');
  const { results } = await statement.all<QuestionRow>();
  if (!asCsv) return json(results);
  const rows = results.map((row) => [row.created_at, row.video_id, row.at === null ? '' : String(row.at), row.name ?? '', row.email ?? '', row.question].map(csvCell).join(','));
  return new Response(['date,video,seconds,name,email,question', ...rows].join('\r\n'), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="questions.csv"', 'Cache-Control': 'no-store' },
  });
}
