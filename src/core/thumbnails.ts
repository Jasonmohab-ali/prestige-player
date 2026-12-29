import { parseCaptions } from './captions';

/** Picture for a moment in the video. With `crop` it is one part of a larger image with many of them. */
export interface Thumbnail {
  url: string;
  crop?: { x: number; y: number; width: number; height: number };
}

export interface TimedThumbnail extends Thumbnail {
  start: number;
  end: number;
}

function addressOf(text: string, base: string): URL | null {
  try {
    const url = new URL(text, base);
    return /^https?:$/.test(url.protocol) ? url : null;
  } catch {
    return null;
  }
}

/** Reads a WebVTT file in which every cue names an image, such as "sheet.jpg#xywh=160,0,160,90". Links count from the address of the file. */
export function parseThumbnails(content: string, base: string): TimedThumbnail[] {
  return parseCaptions(content).flatMap(({ start, end, text }) => {
    const url = addressOf(text.split('\n')[0]!.trim(), base);
    if (!url) return [];
    const [x, y, width, height] = (url.hash.match(/^#xywh=(?:pixel:)?(\d+),(\d+),(\d+),(\d+)$/)?.slice(1) ?? []).map(Number);
    url.hash = '';
    return [{ start, end, url: url.href, ...(x !== undefined && y !== undefined && width && height && { crop: { x, y, width, height } }) }];
  });
}

/** The picture for this moment, or the last one before it when the file leaves a hole. */
export const thumbnailAt = (list: TimedThumbnail[], time: number): Thumbnail | undefined => list.filter((item) => item.start <= time).at(-1) ?? list[0];
