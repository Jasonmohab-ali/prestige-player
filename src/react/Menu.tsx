import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

interface MenuProps {
  label: string;
  /** Tekst of pictogram op de knop. */
  icon: ReactNode;
  pressed?: boolean;
  wide?: boolean;
  children: (close: () => void) => ReactNode;
}

/** Knop met uitklapvenster. Sluit met Escape, een klik ernaast of een keuze. */
export function Menu({ label, icon, pressed, wide, children }: MenuProps) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  const close = () => {
    setOpen(false);
    button.current?.focus();
  };

  return (
    <div className="pp-menu" ref={root} onKeyDown={(event) => {
      if (event.key !== 'Escape' || !open) return;
      event.stopPropagation();
      event.preventDefault();
      close();
    }}>
      <button ref={button} type="button" className="pp-button" aria-label={label} title={label} aria-expanded={open}
        aria-controls={open ? panelId : undefined} data-active={pressed || undefined} onClick={() => setOpen(!open)}>
        {icon}
      </button>
      {open && (
        <div id={panelId} className="pp-panel" role="group" aria-label={label} data-wide={wide || undefined}>
          {children(close)}
        </div>
      )}
    </div>
  );
}

export function MenuOption({ selected, onSelect, children }: { selected: boolean; onSelect: () => void; children: ReactNode }) {
  return (
    <button type="button" className="pp-option" aria-pressed={selected} onClick={onSelect}>{children}</button>
  );
}
