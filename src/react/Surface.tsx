import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { formatTime } from '../core/time';
import { usePlayer, usePlayerState } from './context';
import { BackwardIcon, FastIcon } from './icons';
import { fill } from './labels';
import { ThumbnailImage, type FindThumbnail } from './Thumbnail';

const DOUBLE_TAP = 280;
const HOLD = 500;
/** Pixels a finger may move and still count as a tap. */
const SLACK = 12;
/** Phones use the edge of the screen to go back to the previous page. */
const EDGE = 24;
const STEP = 10;
/** Seconds that one swipe across the whole player covers. */
const SWIPE_SPAN = 120;
const HINT = 700;
/** Browsers send a mouse click after a tap; within this time it is the same tap. */
const GHOST_CLICK = 800;

type Side = 'left' | 'middle' | 'right';
const sideAt = (share: number): Side => (share < 0.35 ? 'left' : share > 0.65 ? 'right' : 'middle');

interface Touch {
  id: number;
  x: number;
  y: number;
  width: number;
  side: Side;
  /** The buttons were out of view when the finger came down. */
  wasHidden: boolean;
  kind: 'tap' | 'hold' | 'swipe' | 'ignored';
  from: number;
  target: number;
}

interface SurfaceProps {
  /** The buttons are out of view now. */
  hidden: boolean;
  onFullscreen: () => void;
  findThumbnail: FindThumbnail | undefined;
}

/** The picture itself: a click plays or pauses, and on a touch screen it also understands double taps, swipes and holding. */
export function Surface({ hidden, onFullscreen, findThumbnail }: SurfaceProps) {
  const { controller, config, labels } = usePlayer();
  const fast = usePlayerState((state) => state.fast);
  const gestures = config.behavior.touchGestures;
  const hasBar = Object.entries(config.controls).some(([name, on]) => on && name !== 'largePlay');
  const touch = useRef<Touch | null>(null);
  const touchedAt = useRef(-Infinity);
  const lastTap = useRef<{ side: Side; time: number } | null>(null);
  const tapTimer = useRef<number | undefined>(undefined);
  const holdTimer = useRef<number | undefined>(undefined);
  const hintTimer = useRef<number | undefined>(undefined);
  const [skipped, setSkipped] = useState<{ side: Side; seconds: number } | null>(null);
  const [swipe, setSwipe] = useState<{ from: number; target: number } | null>(null);
  useEffect(() => () => [tapTimer, holdTimer, hintTimer].forEach((timer) => window.clearTimeout(timer.current)), []);

  const skip = (side: Side) => {
    const before = controller.getState().currentTime;
    controller.skip(side === 'left' ? -STEP : STEP);
    const seconds = Math.round(Math.abs(controller.getState().currentTime - before));
    if (seconds === 0) return;
    setSkipped((current) => ({ side, seconds: seconds + (current?.side === side ? current.seconds : 0) }));
    window.clearTimeout(hintTimer.current);
    hintTimer.current = window.setTimeout(() => setSkipped(null), HINT);
  };

  const tap = (current: Touch) => {
    const { started, previewing, playing } = controller.getState();
    const now = performance.now();
    const previous = lastTap.current;
    if (previous && previous.side === current.side && now - previous.time < DOUBLE_TAP) {
      window.clearTimeout(tapTimer.current);
      if (current.side === 'middle') {
        lastTap.current = null;
        if (config.controls.fullscreen) onFullscreen();
      } else {
        // Another tap right after this one skips again.
        lastTap.current = { side: current.side, time: now + HINT - DOUBLE_TAP };
        skip(current.side);
      }
      return;
    }
    lastTap.current = started && !previewing ? { side: current.side, time: now } : null;
    if (!started || previewing) controller.toggle();
    // The first tap only brings the buttons back, otherwise nobody can look at the time without pausing.
    else if (playing && current.wasHidden && hasBar) return;
    else tapTimer.current = window.setTimeout(() => controller.toggle(), DOUBLE_TAP);
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'touch' || !gestures) return;
    touchedAt.current = performance.now();
    if (!event.isPrimary) {
      end(true);
      return;
    }
    const box = event.currentTarget.getBoundingClientRect();
    const { currentTime } = controller.getState();
    const atEdge = event.clientX < EDGE || event.clientX > window.innerWidth - EDGE;
    touch.current = {
      id: event.pointerId, x: event.clientX, y: event.clientY, width: box.width, side: sideAt((event.clientX - box.left) / box.width),
      wasHidden: hidden, kind: 'tap', from: atEdge ? -1 : currentTime, target: currentTime,
    };
    holdTimer.current = window.setTimeout(() => {
      if (touch.current?.kind === 'tap') touch.current.kind = controller.playFast(true) ? 'hold' : 'ignored';
    }, HOLD);
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const current = touch.current;
    if (!current || current.id !== event.pointerId) return;
    const across = event.clientX - current.x;
    if (current.kind === 'tap' && Math.hypot(across, event.clientY - current.y) > SLACK) {
      window.clearTimeout(holdTimer.current);
      const { duration, started, live } = controller.getState();
      const sideways = Math.abs(across) > Math.abs(event.clientY - current.y);
      current.kind = sideways && duration > 0 && started && !live && current.from >= 0 ? 'swipe' : 'ignored';
    }
    if (current.kind !== 'swipe') return;
    const { duration, reached } = controller.getState();
    const limit = config.behavior.noSkipAhead ? reached : duration;
    current.target = Math.min(limit, Math.max(0, current.from + (across / current.width) * Math.min(SWIPE_SPAN, duration)));
    setSwipe({ from: current.from, target: current.target });
  };

  const end = (cancelled: boolean) => {
    const current = touch.current;
    touch.current = null;
    touchedAt.current = performance.now();
    window.clearTimeout(holdTimer.current);
    setSwipe(null);
    if (!current) return;
    if (current.kind === 'hold') controller.playFast(false);
    if (cancelled) return;
    if (current.kind === 'swipe') controller.seek(current.target);
    if (current.kind === 'tap') tap(current);
  };

  const isGhost = () => performance.now() - touchedAt.current < GHOST_CLICK;
  const difference = swipe ? Math.round(swipe.target - swipe.from) : 0;

  return (
    <>
      <div className="pp-surface" data-gestures={gestures || undefined} onClick={() => { if (!isGhost()) controller.toggle(); }}
        onDoubleClick={() => { if (config.controls.fullscreen && !isGhost()) onFullscreen(); }}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove}
        onPointerUp={(event) => { if (event.pointerId === touch.current?.id) end(false); }}
        onPointerCancel={(event) => { if (event.pointerId === touch.current?.id) end(true); }} />
      {skipped && (
        <span className="pp-skipped" data-side={skipped.side} aria-hidden="true">
          {skipped.side === 'left' ? <BackwardIcon /> : <FastIcon />}{fill(labels.secondsShort, { seconds: String(skipped.seconds) })}
        </span>
      )}
      {swipe && (
        <span className="pp-swipe" aria-hidden="true">
          <ThumbnailImage thumbnail={findThumbnail?.(swipe.target)} />
          <b>{formatTime(swipe.target)}</b>
          <span>{difference < 0 ? '-' : '+'}{fill(labels.secondsShort, { seconds: String(Math.abs(difference)) })}</span>
        </span>
      )}
      {fast && <span className="pp-fast" role="status"><span className="pp-sr">{labels.speed}</span>2x <FastIcon /></span>}
    </>
  );
}
