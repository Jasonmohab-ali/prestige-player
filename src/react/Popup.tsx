import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLabels, usePrestigeSettings } from './context';
import { CloseIcon, PlayIcon } from './icons';
import { fill } from './labels';
import { PrestigePlayer, type PrestigePlayerProps } from './PrestigePlayer';

export interface PopupProps extends PrestigePlayerProps {
  /** Text for a regular button. */
  buttonText?: string;
  /** Image as a button, with a start icon over it. */
  imageUrl?: string;
  /** Own content as a button. Do not put links or buttons in it. */
  children?: ReactNode;
}

export function Popup({ buttonText, imageUrl, children, ...player }: PopupProps) {
  const { media } = usePrestigeSettings();
  const labels = useLabels(player.language);
  const [open, setOpen] = useState(false);
  const title = player.title ?? (player.mediaId ? media[player.mediaId]?.title : undefined) ?? '';
  const label = title ? fill(labels.playVideo, { title }) : labels.play;
  return (
    <>
      <button type="button" className={children ? 'pp-trigger' : imageUrl ? 'pp-trigger pp-trigger-image' : 'pp-cta pp-trigger-button'}
        aria-haspopup="dialog" {...(!children && !buttonText && { 'aria-label': label })} onClick={() => setOpen(true)}>
        {children ?? (imageUrl ? <><img src={imageUrl} alt="" /><span className="pp-start"><PlayIcon /></span></> : (buttonText ?? labels.play))}
      </button>
      {open && <PopupDialog label={title || label} closeLabel={labels.close} player={player} onClose={() => setOpen(false)} />}
    </>
  );
}

function PopupDialog({ label, closeLabel, player, onClose }: { label: string; closeLabel: string; player: PrestigePlayerProps; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  return (
    <dialog ref={dialog} className="pp-dialog" aria-label={label} onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <button type="button" className="pp-button pp-dismiss" aria-label={closeLabel} onClick={onClose}><CloseIcon /></button>
      <PrestigePlayer autoplay {...player} />
    </dialog>
  );
}
