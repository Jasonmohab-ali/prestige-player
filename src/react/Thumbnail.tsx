import { useEffect, useMemo, useState } from 'react';
import { cloudflareBase } from '../core/source';
import { parseThumbnails, thumbnailAt, type Thumbnail, type TimedThumbnail } from '../core/thumbnails';
import type { VideoSource } from '../core/types';
import { usePlayer, usePlayerState } from './context';

export type FindThumbnail = (time: number) => Thumbnail | undefined;

const WIDTH = 128;

/** Finds the picture for a moment: from your own file, or from Cloudflare, which makes them by itself. */
export function useThumbnails(source: VideoSource, file: string | undefined, hasToken: boolean): FindThumbnail | undefined {
  const { controller } = usePlayer();
  const started = usePlayerState((state) => state.started);
  const [list, setList] = useState<TimedThumbnail[]>([]);
  // Loose pictures of a video with a copy lock would make the lock pointless.
  const address = source.type === 'protected' ? undefined : file;
  useEffect(() => {
    if (!address || !started) return;
    const request = new AbortController();
    const url = new URL(address, window.location.href).href;
    fetch(url, { signal: request.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Thumbnails not found (${response.status})`);
        return parseThumbnails(await response.text(), url);
      })
      .then(setList, (error: unknown) => {
        if (!request.signal.aborted) controller.emit('error', error instanceof Error ? error.message : 'Thumbnails could not be loaded.');
      });
    return () => request.abort();
  }, [address, started, controller]);

  return useMemo(() => {
    if (list.length > 0) return (time: number) => thumbnailAt(list, time);
    if (source.type !== 'cloudflare' || hasToken) return undefined;
    return (time: number) => ({ url: `${cloudflareBase(source)}/thumbnails/thumbnail.jpg?time=${Math.floor(time / 5) * 5}s&height=144` });
  }, [list, source.type, source.id, hasToken]);
}

export function ThumbnailImage({ thumbnail }: { thumbnail: Thumbnail | undefined }) {
  if (!thumbnail) return null;
  const { url, crop } = thumbnail;
  if (!crop) return <img className="pp-thumbnail" src={url} alt="" width={WIDTH} height={72} />;
  const scale = WIDTH / crop.width;
  return (
    <span className="pp-thumbnail" style={{ width: WIDTH, height: crop.height * scale }}>
      <img src={url} alt="" style={{ width: crop.width, height: crop.height, objectPosition: `${-crop.x}px ${-crop.y}px`, transform: `scale(${scale})` }} />
    </span>
  );
}
