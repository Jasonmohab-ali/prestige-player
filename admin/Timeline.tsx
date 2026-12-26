import { useSyncExternalStore } from 'react';
import { parseTime, type Chapter, type PlayerController, type PresetConfig, type TimedOverlay } from '../src';

type Group = 'Hoofdstukken' | 'Lagen' | 'E-mailformulier' | 'Aanbod' | 'Balk eronder';

/** Iets wat op een bepaald moment in de video gebeurt, in procenten van de lengte. */
interface Moment {
  id: string;
  label: string;
  group: Group;
  from: number;
  /** Ontbreekt bij iets wat op één moment verschijnt. */
  to?: number;
}

interface TimelineProps {
  controller: PlayerController | null;
  chapters: Chapter[];
  overlays: TimedOverlay[];
  config: Pick<PresetConfig, 'emailCapture' | 'callToAction' | 'actionBar'>;
  onOpen: (group: Group, percent: number) => void;
}

/** Zo breed is een blokje minstens, in procenten: smaller is de tekst niet te lezen. */
const LEAST = 17;
const nothing = () => () => undefined;

function chapterMoments(chapters: Chapter[], duration: number): Moment[] {
  const starts = chapters.flatMap(({ time, title }, index) => {
    const seconds = parseTime(time);
    return seconds === null || seconds >= duration ? [] : [{ id: `${index}`, seconds, label: title || 'Zonder titel' }];
  }).sort((a, b) => a.seconds - b.seconds);
  return starts.map(({ id, seconds, label }, index) => ({
    id, label, group: 'Hoofdstukken', from: (seconds / duration) * 100, to: ((starts[index + 1]?.seconds ?? duration) / duration) * 100,
  }));
}

function overlayMoments(overlays: TimedOverlay[], duration: number): Moment[] {
  return overlays.flatMap(({ id, text, from, to }): Moment[] => {
    const start = from === undefined ? 0 : (parseTime(from) ?? 0);
    if (start >= duration) return [];
    const end = to === undefined ? null : parseTime(to);
    return [{ id, label: text || 'Afbeelding', group: 'Lagen', from: (start / duration) * 100, to: (Math.min(end ?? duration, duration) / duration) * 100 }];
  });
}

/** Verdeelt momenten over zo min mogelijk regels, zonder dat ze elkaar bedekken. */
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

/** Laat onder het voorbeeld zien wat wanneer in beeld komt. Een klik opent de instellingen en springt naar dat moment. */
export function Timeline({ controller, chapters, overlays, config, onOpen }: TimelineProps) {
  const subscribe = controller?.subscribe ?? nothing;
  const duration = useSyncExternalStore(subscribe, () => controller?.getState().duration ?? 0);
  const time = useSyncExternalStore(subscribe, () => controller?.getState().currentTime ?? 0);
  const { emailCapture, callToAction, actionBar } = config;
  const parts = duration > 0 ? chapterMoments(chapters, duration) : [];
  const moments: Moment[] = [
    ...(duration > 0 ? overlayMoments(overlays, duration) : []),
    ...(emailCapture.enabled ? [{ id: 'email', label: 'E-mailformulier', group: 'E-mailformulier', from: emailCapture.at } as const] : []),
    ...(callToAction.enabled ? [{ id: 'aanbod', label: 'Aanbod', group: 'Aanbod', from: callToAction.at } as const] : []),
    ...(actionBar.enabled ? [{ id: 'balk', label: 'Balk eronder', group: 'Balk eronder', from: actionBar.at, to: 100 } as const] : []),
  ];
  const waiting = duration <= 0 && chapters.length + overlays.length > 0;
  const empty = !waiting && parts.length + moments.length === 0;

  return (
    <section className="timeline" aria-label="Tijdlijn">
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
      {waiting && <p>Speel de video af. Dan staan je hoofdstukken en lagen hier op hun plek.</p>}
      {empty && <p>Voeg je een hoofdstuk, laag of formulier toe, dan zie je hier wanneer het in beeld komt.</p>}
    </section>
  );
}
