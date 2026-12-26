import { useEffect, useRef, useState, type RefObject } from 'react';
import type { PlayerController } from '../core/controller';

const HIDE_DELAY = 2000;

/** Pauzeert als het tabblad of de speler uit beeld is, en gaat verder zodra de kijker terug is. */
export function useFocusMode(controller: PlayerController, slot: RefObject<HTMLElement | null>, enabled: boolean, ignoreScroll: boolean) {
  useEffect(() => {
    const element = slot.current;
    if (!enabled || !element) return;
    let inView = true;
    let pausedByUs = false;
    const check = () => {
      const visible = !document.hidden && (inView || ignoreScroll);
      if (!visible && controller.getState().playing) {
        pausedByUs = true;
        controller.pause();
      } else if (visible && pausedByUs) {
        pausedByUs = false;
        void controller.play();
      }
    };
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry ? entry.intersectionRatio >= 0.25 : true;
      check();
    }, { threshold: [0, 0.25] });
    observer.observe(element);
    document.addEventListener('visibilitychange', check);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', check);
    };
  }, [controller, slot, enabled, ignoreScroll]);
}

/** Zet de speler in de hoek zodra hij tijdens het afspelen uit beeld scrolt. */
export function useSticky(controller: PlayerController, slot: RefObject<HTMLElement | null>, enabled: boolean) {
  const [sticky, setSticky] = useState(false);
  const dismissed = useRef(false);
  useEffect(() => {
    const element = slot.current;
    if (!enabled || !element) return;
    let inView = true;
    const update = () => {
      if (inView) {
        dismissed.current = false;
        setSticky(false);
      } else if (controller.getState().playing && !dismissed.current) {
        setSticky(true);
      }
    };
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry?.isIntersecting ?? true;
      update();
    });
    observer.observe(element);
    const unsubscribe = controller.subscribe(update);
    return () => {
      observer.disconnect();
      unsubscribe();
    };
  }, [controller, slot, enabled]);
  return {
    sticky: enabled && sticky,
    dismiss: () => {
      dismissed.current = true;
      setSticky(false);
      controller.pause();
    },
  };
}

interface WebkitVideo extends HTMLVideoElement {
  webkitEnterFullscreen?: () => void;
}

/** Volledig scherm via de browser, op iPhone via het videoelement en anders over de hele pagina. */
export function useFullscreen(controller: PlayerController, root: RefObject<HTMLElement | null>) {
  const [mode, setMode] = useState<'off' | 'native' | 'page'>('off');
  useEffect(() => {
    const update = () => setMode((current) => {
      if (document.fullscreenElement && document.fullscreenElement === root.current) return 'native';
      return current === 'native' ? 'off' : current;
    });
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, [root]);
  useEffect(() => {
    if (mode !== 'page') return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') setMode('off'); };
    document.addEventListener('keydown', onKeyDown);
    document.documentElement.classList.add('pp-page-locked');
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.documentElement.classList.remove('pp-page-locked');
    };
  }, [mode]);

  const toggle = () => {
    if (mode === 'native') void document.exitFullscreen();
    else if (mode === 'page') setMode('off');
    else if (root.current?.requestFullscreen) root.current.requestFullscreen().catch(() => setMode('page'));
    else {
      const video = controller.video as WebkitVideo | null;
      // Het volledige scherm van de iPhone zelf toont geen watermerk.
      if (video?.webkitEnterFullscreen && !controller.getState().mark) video.webkitEnterFullscreen();
      else setMode('page');
    }
  };
  return { mode, toggle };
}

/** Geeft aan of de knoppen verborgen mogen zijn: na twee seconden zonder beweging tijdens het afspelen. */
export function useIdle(enabled: boolean) {
  const [idle, setIdle] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const wake = () => {
    setIdle(false);
    window.clearTimeout(timer.current);
    if (enabled) timer.current = window.setTimeout(() => setIdle(true), HIDE_DELAY);
  };
  const sleep = () => {
    window.clearTimeout(timer.current);
    if (enabled) setIdle(true);
  };
  return { idle: enabled && idle, wake, sleep };
}
