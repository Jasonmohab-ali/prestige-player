import { useSyncExternalStore } from 'react';
import { parseTime, type Chapter, type PlayerController, type PresetConfig, type TimedOverlay } from '../src';

type Group = 'Chapters' | 'Overlays' | 'Email form' | 'Offer' | 'Bar below' | 'Webinar' | 'Giveaway' | 'Upsell';

/** Something that happens at a certain point in the video, in percent of its length. */
interface Moment {
  id: string;
  label: string;
  group: Group;
  from: number;
  /** Missing for something that appears at a single moment. */
  to?: number;
}

interface TimelineProps {
  controller: PlayerController | null;
  chapters: Chapter[];
  overlays: TimedOverlay[];
  config: Pick<PresetConfig, 'emailCapture' | 'callToAction' | 'actionBar' | 'stickyOffer' | 'giveaway' | 'upsell'>;
  onOpen: (group: Group, percent: number) => void;
}

/** A block is at least this wide, in percent: any narrower and the text cannot be read. */
const LEAST = 17;
const nothing = () => () => undefined;

function chapterMoments(chapters: Chapter[], duration: number): Moment[] {
  const starts = chapters.flatMap(({ time, title }, index) => {
    const seconds = parseTime(time);
    return seconds === null || seconds >= duration ? [] : [{ id: `${index}`, seconds, label: title || 'Untitled' }];
  }).sort((a, b) => a.seconds - b.seconds);
  return starts.map(({ id, seconds, label }, index) => ({
    id, label, group: 'Chapters', from: (seconds / duration) * 100, to: ((starts[index + 1]?.seconds ?? duration) / duration) * 100,
  }));
}

function overlayMoments(overlays: TimedOverlay[], duration: number): Moment[] {
  return overlays.flatMap(({ id, text, from, to }): Moment[] => {
    const start = from === undefined ? 0 : (parseTime(from) ?? 0);
    if (start >= duration) return [];
    const end = to === undefined ? null : parseTime(to);
    return [{ id, label: text || 'Image', group: 'Overlays', from: (start / duration) * 100, to: (Math.min(end ?? duration, duration) / duration) * 100 }];
  });
}

/** Spreads moments over as few rows as possible without covering each other. */
export function lanes(moments: Moment[]): Moment[][] {
  const rows: Array<{ end: number; items: Moment[] }> = [];
  for (const moment of [...moments].sort((a, b) => left(a) - left(b))) {
    const start = left(moment);
    const end = start + width(moment);
    const row = rows.find((item) => item.end <= start);
    if (row) {
      row.items.push(moment);
      row.end = end;
    } else {
      rows.push({ end, items: [moment] });
    }
  }
  return rows.map(({ items }) => items);
}
const width = ({ from, to = from }: Moment) => Math.max(LEAST, to - from);
const left = (moment: Moment) => Math.min(moment.from, 100 - width(moment));

/** Shows below the preview what appears when. A click opens the settings and jumps to that moment. */
export function Timeline({ controller, chapters, overlays, config, onOpen }: TimelineProps) {
  const subscribe = controller?.subscribe ?? nothing;
  const duration = useSyncExternalStore(subscribe, () => controller?.getState().duration ?? 0);
  const time = useSyncExternalStore(subscribe, () => controller?.getState().currentTime ?? 0);
  const { emailCapture, callToAction, actionBar, stickyOffer, giveaway, upsell } = config;
  // An upsell after a click has no moment of its own.
  const cards = [
    ...(stickyOffer.enabled ? [{ id: 'webinar', label: 'Offer that stays', group: 'Webinar', at: stickyOffer.at } as const] : []),
    ...(giveaway.enabled && giveaway.when === 'moment' ? [{ id: 'giveaway', label: 'Giveaway', group: 'Giveaway', at: giveaway.at } as const] : []),
    ...(upsell.enabled && upsell.when === 'moment' ? [{ id: 'upsell', label: 'Upsell', group: 'Upsell', at: upsell.at } as const] : []),
  ];
  const parts = duration > 0 ? chapterMoments(chapters, duration) : [];
  const moments: Moment[] = [
    ...(duration > 0 ? overlayMoments(overlays, duration) : []),
    ...(emailCapture.enabled ? [{ id: 'email', label: 'Email form', group: 'Email form', from: emailCapture.at } as const] : []),
    ...(callToAction.enabled ? [{ id: 'aanbod', label: 'Offer', group: 'Offer', from: callToAction.at } as const] : []),
    ...(actionBar.enabled ? [{ id: 'balk', label: 'Bar below', group: 'Bar below', from: actionBar.at, to: 100 } as const] : []),
    ...cards.flatMap(({ id, label, group, at }): Moment[] => {
      const start = parseTime(at) ?? 0;
      return start < duration ? [{ id, label, group, from: (start / duration) * 100, to: 100 }] : [];
    }),
  ];
  const waiting = duration <= 0 && chapters.length + overlays.length > 0;
  const empty = !waiting && parts.length + moments.length === 0;

  return (
    <section className="timeline" aria-label="Timeline">
      {(parts.length > 0 || moments.length > 0) && (
        <div className="timeline-track">
          {parts.length > 0 && (
            <div className="timeline-row">
              {parts.map((part) => (
                <button key={part.id} type="button" className="timeline-chapter" title={part.label} style={{ left: `${part.from}%`, width: `calc(${part.to! - part.from}% - 2px)` }} onClick={() => onOpen(part.group, part.from)}>{part.label}</button>
              ))}
            </div>
          )}
          {lanes(moments).map((row) => (
            <div className="timeline-row" key={row[0]!.id}>
              {row.map((moment) => (
                <button key={moment.id} type="button" title={moment.label} style={{ left: `${left(moment)}%`, width: `calc(${width(moment)}% - 2px)` }} onClick={() => onOpen(moment.group, moment.from)}>{moment.label}</button>
              ))}
            </div>
          ))}
          {duration > 0 && <span className="timeline-now" aria-hidden="true" style={{ left: `${Math.min(100, (time / duration) * 100)}%` }} />}
        </div>
      )}
      {waiting && <p>Play the video to see your chapters and overlays in place here.</p>}
      {empty && <p>Add a chapter, overlay or form, and you will see here when it appears.</p>}
    </section>
  );
}
