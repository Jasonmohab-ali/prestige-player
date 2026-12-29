import { usePlayer, usePlayerState } from './context';
import { CloseIcon } from './icons';
import { useFocus } from './use-focus';

type Row = [keys: string[], meaning: string];
const row = (shown: boolean, keys: string[], meaning: string): Row[] => (shown ? [[keys, meaning]] : []);

/** Overview of the keys, opened with a question mark. */
export function Shortcuts({ audio, onClose }: { audio: boolean; onClose: () => void }) {
  const { config, labels } = usePlayer();
  const close = useFocus<HTMLButtonElement>();
  const live = usePlayerState((state) => state.live);
  const hasRate = usePlayerState((state) => state.capabilities.rate);
  const free = !live && !config.behavior.noSkipAhead;
  const rows: Row[] = [
    [['K', labels.spaceBar], `${labels.play} / ${labels.pause}`],
    ...row(free && hasRate, [labels.holdSpaceBar], labels.fast),
    ...row(!live, ['←', '→'], labels.skipFive),
    ...row(!live, ['J', 'L'], labels.skipTen),
    ...row(!live, ['0', '9'], labels.jumpTo),
    [['↑', '↓'], labels.volume],
    [['M'], labels.mute],
    [['C'], labels.captions],
    ...row(!live && hasRate, ['<', '>'], labels.speed),
    ...row(!audio, ['F'], labels.fullscreen),
  ];
  return (
    <div className="pp-modal pp-shortcuts" role="dialog" aria-label={labels.shortcuts} onKeyDown={(event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onClose();
    }}>
      <button ref={close} type="button" className="pp-button pp-dismiss" aria-label={labels.close} onClick={onClose}><CloseIcon /></button>
      <dl>
        {rows.map(([keys, meaning]) => (
          <div key={meaning}><dt>{keys.map((key) => <kbd key={key}>{key}</kbd>)}</dt><dd>{meaning}</dd></div>
        ))}
      </dl>
    </div>
  );
}
