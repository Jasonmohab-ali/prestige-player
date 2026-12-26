/** Start, size in bytes and length in seconds of one piece of an mp3. */
export type AudioSegment = [offset: number, size: number, seconds: number];

const SEGMENT_SECONDS = 10;
const BITRATES = {
  1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
} as const;
const SAMPLE_RATES: Record<number, readonly number[]> = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };

interface Frame {
  size: number;
  seconds: number;
}

function frameAt(data: Uint8Array, at: number): Frame | null {
  if (at + 4 > data.length || data[at] !== 0xff || (data[at + 1]! & 0xe0) !== 0xe0) return null;
  const version = (data[at + 1]! >> 3) & 3;
  const layer = (data[at + 1]! >> 1) & 3;
  const kbps = BITRATES[version === 3 ? 1 : 2][data[at + 2]! >> 4];
  const rate = SAMPLE_RATES[version]?.[(data[at + 2]! >> 2) & 3];
  if (layer !== 1 || !kbps || !rate) return null;
  const samples = version === 3 ? 1152 : 576;
  return { size: Math.floor((samples / 8) * kbps * 1000 / rate) + ((data[at + 2]! >> 1) & 1), seconds: samples / rate };
}

/** Leaves out the tag at the front, which can hold a whole cover image. */
function skipTag(data: Uint8Array): number {
  if (data[0] !== 0x49 || data[1] !== 0x44 || data[2] !== 0x33) return 0;
  return 10 + ((data[6]! << 21) | (data[7]! << 14) | (data[8]! << 7) | data[9]!);
}

/** Cuts an mp3 into pieces of about ten seconds, always between two frames. Returns nothing for another kind of file. */
export function cutMp3(data: Uint8Array): AudioSegment[] {
  const segments: AudioSegment[] = [];
  let at = skipTag(data);
  let start = at;
  let seconds = 0;
  const close = () => {
    if (seconds > 0) segments.push([start, at - start, Math.round(seconds * 1000) / 1000]);
    seconds = 0;
  };
  while (at < data.length) {
    const frame = frameAt(data, at);
    // A single match can be a coincidence; a real frame is followed by the next one or by the end of the file.
    if (frame && (at + frame.size >= data.length || frameAt(data, at + frame.size) || seconds > 0)) {
      if (seconds === 0) start = at;
      at = Math.min(data.length, at + frame.size);
      seconds += frame.seconds;
      if (seconds >= SEGMENT_SECONDS) close();
    } else {
      close();
      at += 1;
    }
  }
  close();
  return segments;
}
