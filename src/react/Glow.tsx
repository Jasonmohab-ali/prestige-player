import { useEffect, useRef } from 'react';
import { usePlayer } from './context';

const INTERVAL = 100;
/** Small on purpose: the blur hides every detail anyway. */
const [WIDTH, HEIGHT] = [32, 18];
/** Share of the new picture in every step, so the colors flow into each other. */
const BLEND = 0.2;

/** Lets the colors of the picture shine into the empty space next to a video that does not fill the player. */
export function Glow() {
  const { controller } = usePlayer();
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = canvas.current!;
    const context = element.getContext('2d');
    if (!context) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let shown = -1;
    const draw = () => {
      const { video } = controller;
      if (document.hidden || !video || video.readyState < 2 || video.currentTime === shown) return;
      const jumped = shown < 0 || Math.abs(video.currentTime - shown) > 3;
      if (calm && !jumped) return;
      const box = element.parentElement!.getBoundingClientRect();
      const fills = Math.abs((video.videoWidth / video.videoHeight) / (box.width / box.height) - 1) < 0.01;
      element.hidden = fills;
      if (fills) return;
      shown = video.currentTime;
      context.globalAlpha = jumped ? 1 : BLEND;
      context.drawImage(video, 0, 0, WIDTH, HEIGHT);
    };
    const timer = window.setInterval(draw, INTERVAL);
    return () => window.clearInterval(timer);
  }, [controller]);
  return <canvas ref={canvas} className="pp-glow" width={WIDTH} height={HEIGHT} aria-hidden="true" />;
}
