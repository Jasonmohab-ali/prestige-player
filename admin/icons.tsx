import type { ReactNode } from 'react';

const SHAPES = {
  videos: <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m10 9 5 3-5 3z" /></>,
  styles: <><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>,
  security: <><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>,
  stats: <path d="M4 5v14h16M7 9l4 2 3 4 5 1" />,
  viewers: <><circle cx="9" cy="8" r="3.5" /><path d="M3 19c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5M15.5 5a3.5 3.5 0 0 1 0 6.5M17 14c2.4.6 4 2.4 4 5" /></>,
  playlists: <><path d="M4 6h16M4 12h8M4 18h8" /><path d="m16 12 5 3.5-5 3.5z" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M18.4 5.6l-2.2 2.2M7.8 16.2l-2.2 2.2" /></>,
  exit: <path d="M10 5H5v14h5M14 8l4 4-4 4M18 12H9" />,
  up: <path d="m7 14 5-5 5 5" />,
  expand: <path d="m7 10 5 5 5-5" />,
  search: <><circle cx="11" cy="11" r="6" /><path d="m16 16 4 4" /></>,
  back: <path d="m14 6-6 6 6 6" />,
  open: <><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 7.6-1.7" /></>,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof SHAPES;

export function Icon({ name }: { name: IconName }) {
  return <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">{SHAPES[name]}</svg>;
}
