import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { formatTime, parseTime, percentOf } from '../core/time';
import type { Chapter } from '../core/types';
import { usePlayer, usePlayerState } from './context';
import { Popularity } from './Popularity';
import { ThumbnailImage, type FindThumbnail } from './Thumbnail';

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

interface ProgressProps {
  chapters: ResolvedChapter[];
  findThumbnail: FindThumbnail | undefined;
  popularity: number[] | undefined;
}

export function Progress({ chapters, findThumbnail, popularity }: ProgressProps) {
  const { controller, config, labels } = usePlayer();
  const { noSkipAhead } = config.behavior;
  const limit = usePlayerState((state) => (noSkipAhead ? state.reached : state.duration));
  const duration = usePlayerState((state) => state.duration);
  const currentTime = usePlayerState((state) => state.currentTime);
  const buffered = usePlayerState((state) => state.buffered);
  const bar = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const shown = drag ?? currentTime;

  const segments = useMemo(() => {
    if (duration <= 0) return [{ from: 0, to: 100 }];
    const starts = [0, ...chapters.map((chapter) => chapter.time).filter((time) => time > 0 && time < duration)];
    return starts.map((time, index) => ({ from: percentOf(time, duration), to: percentOf(starts[index + 1] ?? duration, duration) }));
  }, [chapters, duration]);

  const timeFrom = (event: PointerEvent) => {
    const box = bar.current!.getBoundingClientRect();
    return Math.min(limit, Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)) * duration);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const steps: Record<string, number> = { ArrowLeft: -5, ArrowRight: 5, PageDown: -30, PageUp: 30 };
    const step = steps[event.key];
    if (step !== undefined) controller.skip(step);
    else if (event.key === 'Home') controller.seek(0);
    else if (event.key === 'End') controller.seek(duration);
    else return;
    event.preventDefault();
    event.stopPropagation();
  };

  const fillStyle = (from: number, to: number, position: number): CSSProperties => ({
    transform: `scaleX(${Math.min(1, Math.max(0, (position - from) / Math.max(0.001, to - from)))})`,
  });
  const tipTime = drag ?? hover;

  return (
    <div className="pp-progress" data-limited={noSkipAhead || undefined} data-dragging={drag !== null || undefined} ref={bar} role="slider" tabIndex={0} aria-label={labels.seek} aria-valuemin={0}
      aria-valuemax={Math.round(duration)} aria-valuenow={Math.round(shown)} aria-valuetext={`${formatTime(shown)} / ${formatTime(duration)}`}
      onKeyDown={onKeyDown}
      onPointerDown={(event) => {
        if (duration <= 0 || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        setDrag(timeFrom(event));
      }}
      onPointerMove={(event) => {
        if (duration <= 0) return;
        const time = timeFrom(event);
        setHover(time);
        if (drag !== null) setDrag(time);
      }}
      onPointerUp={(event) => {
        if (drag === null) return;
        controller.seek(timeFrom(event));
        setDrag(null);
      }}
      onPointerCancel={() => setDrag(null)}
      onPointerLeave={() => setHover(null)}>
      {config.behavior.mostWatched && <Popularity values={popularity} />}
      <div className="pp-track">
        {segments.map(({ from, to }) => (
          <span key={from} className="pp-segment" style={{ flexGrow: to - from }}>
            <span className="pp-buffered" style={fillStyle(from, to, percentOf(buffered, duration))} />
            <span className="pp-played" style={fillStyle(from, to, percentOf(shown, duration))} />
          </span>
        ))}
      </div>
      <span className="pp-thumb" style={{ left: `${percentOf(shown, duration)}%` }} />
      {tipTime !== null && (
        <span className="pp-tip" style={{ left: `clamp(48px, ${percentOf(tipTime, duration)}%, calc(100% - 48px))` }}>
          <ThumbnailImage thumbnail={findThumbnail?.(tipTime)} />
          <span>{chapterAt(chapters, tipTime)?.title}</span>
          <span>{formatTime(tipTime)}</span>
        </span>
      )}
    </div>
  );
}
