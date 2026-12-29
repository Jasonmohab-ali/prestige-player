import { parseTime } from './time';
import type { Chapter } from './types';

export interface ResolvedChapter {
  time: number;
  title: string;
}

export function resolveChapters(chapters: Chapter[] | undefined): ResolvedChapter[] {
  return (chapters ?? [])
    .map(({ time, title }) => ({ time: parseTime(time), title }))
    .filter((chapter): chapter is ResolvedChapter => chapter.time !== null)
    .sort((a, b) => a.time - b.time);
}

export const chapterAt = (chapters: ResolvedChapter[], time: number) => chapters.filter((chapter) => chapter.time <= time).at(-1);
