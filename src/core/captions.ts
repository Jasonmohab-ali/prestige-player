import type { Cue } from './types';
import { parseTime } from './time';

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&nbsp;': ' ', '&lrm;': '', '&rlm;': '' };

export function cleanCueText(text: string): string {
  return text.replace(/<[^>]*>/g, '').replace(/&(amp|lt|gt|nbsp|lrm|rlm);/g, (entity) => ENTITIES[entity] ?? entity).trim();
}

/** Leest WebVTT en SRT. Blokken zonder leesbare tijden worden overgeslagen. */
export function parseCaptions(content: string): Cue[] {
  const cues: Cue[] = [];
  for (const block of content.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split(/\n{2,}/)) {
    const lines = block.split('\n');
    const timing = lines.findIndex((line) => line.includes('-->'));
    if (timing < 0) continue;
    const [from = '', rest = ''] = lines[timing]!.split('-->');
    const start = parseTime(from);
    const end = parseTime(rest.trim().split(/\s+/)[0] ?? '');
    const text = cleanCueText(lines.slice(timing + 1).join('\n'));
    if (start !== null && end !== null && end > start && text) cues.push({ start, end, text });
  }
  return cues.sort((a, b) => a.start - b.start);
}

export function cueAt(cues: Cue[], time: number): string {
  return cues.filter((cue) => time >= cue.start && time < cue.end).map((cue) => cue.text).join('\n');
}

const normalize = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/\s+/g, ' ').trim();

/** Kleinste aantal tikfouten waarmee `needle` ergens in `text` voorkomt (Sellers-algoritme). */
function closestDistance(needle: string, text: string): number {
  let row = Array.from({ length: needle.length + 1 }, (_, index) => index);
  let best = needle.length;
  for (const character of text) {
    const next = [0];
    for (let index = 1; index <= needle.length; index += 1) {
      const cost = needle[index - 1] === character ? 0 : 1;
      next[index] = Math.min(row[index - 1]! + cost, row[index]! + 1, next[index - 1]! + 1);
    }
    best = Math.min(best, next[needle.length]!);
    row = next;
  }
  return best;
}

export function searchCues(cues: Cue[], query: string, options: { minLength: number; threshold: number }): Cue[] {
  const needle = normalize(query);
  if (needle.length < Math.max(1, options.minLength)) return [];
  return cues
    .map((cue) => {
      const text = normalize(cue.text);
      return { cue, score: text.includes(needle) ? 0 : closestDistance(needle, text) / needle.length };
    })
    .filter(({ score }) => score <= options.threshold)
    .sort((a, b) => a.score - b.score || a.cue.start - b.cue.start)
    .map(({ cue }) => cue);
}
