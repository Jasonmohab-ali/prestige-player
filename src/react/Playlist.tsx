import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { PlayerController } from '../core/controller';
import type { Language, PlayerEvent, Viewer } from '../core/types';
import { useLabels } from './context';
import { CheckIcon, PlayIcon } from './icons';
import { fill } from './labels';
import { PrestigePlayer, type PrestigePlayerProps } from './PrestigePlayer';

export interface PlaylistItem extends PrestigePlayerProps {
  id: string;
  title: string;
  /** Text for the length, such as "4 min". Leave empty to hide it. */
  duration?: string;
}

export interface PlaylistProps {
  items: PlaylistItem[];
  heading?: string;
  /** Language of the texts in the list. */
  language?: Language;
  singular?: string;
  plural?: string;
  /** Seconds to count down to the next video. 0 continues right away. */
  transitionDuration?: number;
  autoAdvance?: boolean;
  highlightColor?: string;
  backgroundColor?: string;
  textColor?: string;
  borderWidth?: number;
  borderRadius?: number;
  /** Who is watching, for every video in the list. */
  viewer?: Viewer;
  onItemChange?: (item: PlaylistItem) => void;
}

export function Playlist({
  items, heading = '', language, singular, plural, transitionDuration = 5, autoAdvance = true,
  highlightColor, backgroundColor, textColor, borderWidth, borderRadius, viewer, onItemChange,
}: PlaylistProps) {
  const labels = useLabels(language);
  const many = plural ?? labels.videos;
  const [currentId, setCurrentId] = useState(items[0]?.id);
  const [finished, setFinished] = useState<ReadonlySet<string>>(new Set());
  const [countdown, setCountdown] = useState<number | null>(null);
  const [playOnLoad, setPlayOnLoad] = useState(false);
  const controller = useRef<PlayerController | null>(null);
  const index = Math.max(0, items.findIndex((item) => item.id === currentId));
  const current = items[index];
  const next = items[index + 1];

  const select = (item: PlaylistItem) => {
    setCountdown(null);
    if (item.id === currentId) {
      void controller.current?.play();
      return;
    }
    setPlayOnLoad(true);
    setCurrentId(item.id);
    onItemChange?.(item);
  };

  const selectNext = useRef(() => {});
  useEffect(() => {
    selectNext.current = () => { if (next) select(next); };
  });

  useEffect(() => {
    if (countdown === null) return;
    const timer = window.setTimeout(() => {
      if (countdown <= 1) selectNext.current();
      else setCountdown(countdown - 1);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [countdown]);

  if (!current) return null;
  const { id, duration: _duration, onEvent, onController, ...playerProps } = current;

  const handleEvent = (event: PlayerEvent) => {
    onEvent?.(event);
    if (event.type === 'play') setCountdown(null);
    if (event.type === 'ended') setFinished((done) => new Set(done).add(id));
    if (event.type !== 'complete' || !next || !autoAdvance) return;
    if (transitionDuration > 0) setCountdown(transitionDuration);
    else select(next);
  };

  const style = {
    ...(highlightColor && { '--pp-brand': highlightColor }),
    ...(backgroundColor && { '--pp-list-bg': backgroundColor }),
    ...(textColor && { '--pp-list-text': textColor }),
    ...(borderWidth !== undefined && { '--pp-list-border': `${borderWidth}px` }),
    ...(borderRadius !== undefined && { '--pp-list-radius': `${borderRadius}px` }),
  } as CSSProperties;

  return (
    <section className="pp-playlist" style={style} aria-label={heading || many}>
      <div className="pp-playlist-player">
        <PrestigePlayer key={id} videoId={playerProps.mediaId ?? id} {...(viewer && { viewer })} {...playerProps} autoplay={playOnLoad || (playerProps.autoplay ?? false)}
          onEvent={handleEvent} onController={(value) => { controller.current = value; onController?.(value); }} />
        {countdown !== null && next && (
          <div className="pp-next" role="status">
            <p>{fill(labels.upNext, { title: next.title })} <span aria-hidden="true">({countdown})</span></p>
            <button type="button" className="pp-cta" onClick={() => select(next)}>{labels.playNow}</button>
            <button type="button" className="pp-link" onClick={() => setCountdown(null)}>{labels.cancel}</button>
          </div>
        )}
      </div>
      <div className="pp-list">
        <header>
          {heading && <h2>{heading}</h2>}
          <p>{items.length} {items.length === 1 ? (singular ?? labels.video) : many}</p>
        </header>
        <ol>
          {items.map((item, position) => (
            <li key={item.id}>
              <button type="button" aria-current={item.id === id || undefined} onClick={() => select(item)}>
                <span className="pp-list-mark">
                  {item.id === id ? <><PlayIcon /><span className="pp-sr">{labels.nowPlaying}</span></>
                    : finished.has(item.id) ? <><CheckIcon /><span className="pp-sr">{labels.watched}</span></> : position + 1}
                </span>
                <span className="pp-list-title">{item.title}</span>
                {item.duration && <span className="pp-list-duration">{item.duration}</span>}
              </button>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
