import { useMemo } from 'react';
import { parseTime } from '../core/time';
import { usePlayer, usePlayerState } from './context';

/**
 * Reactions from an earlier session, each at the moment it was given. The line above them always says where they
 * come from, so they are not taken for a chat that is going on now.
 */
export function Reactions() {
  const { config, labels } = usePlayer();
  const { items, note, visible } = config.reactions;
  const sorted = useMemo(
    () => items.map((item) => ({ ...item, moment: parseTime(item.at) })).filter((item): item is typeof item & { moment: number } => item.moment !== null && item.text.trim() !== '')
      .sort((a, b) => a.moment - b.moment),
    [items],
  );
  const passed = usePlayerState((state) => (state.started ? sorted.filter((item) => item.moment <= state.currentTime).length : 0));
  if (sorted.length === 0) return null;
  const shown = sorted.slice(Math.max(0, passed - Math.max(1, visible)), passed);
  return (
    <section className="pp-reactions" aria-label={labels.reactions}>
      <p className="pp-reactions-note">{note.trim() || labels.reactions}</p>
      <ul>
        {shown.map((item) => <li key={`${item.moment}-${item.text}`}>{item.name && <b>{item.name}</b>}<span>{item.text}</span></li>)}
      </ul>
    </section>
  );
}
