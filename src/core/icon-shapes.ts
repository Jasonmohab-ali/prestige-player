/** One part of an icon on a canvas of 24 by 24. `solid` fills it instead of only drawing the line. */
export type IconShape = { solid?: boolean; width?: number } & (
  | { d: string } | { box: [x: number, y: number, width: number, height: number]; corner: number } | { circle: [x: number, y: number, radius: number] } | { text: string }
);

export interface IconDrawing {
  /** The whole icon is a filled shape without lines. */
  fill?: boolean;
  shapes: IconShape[];
}

/** The icons, for the web page and for apps. */
export const icons = {
  play: { fill: true, shapes: [{ d: 'M7 4.6v14.8c0 .8.9 1.3 1.6.8l11-7.4c.6-.4.6-1.2 0-1.6l-11-7.4C7.9 3.3 7 3.8 7 4.600Z' }] },
  pause: { fill: true, shapes: [{ box: [6, 4, 4.2, 16], corner: 1.2 }, { box: [13.8, 4, 4.2, 16], corner: 1.2 }] },
  replay: { shapes: [{ d: 'M4 12a8 8 0 1 0 2.6-5.9' }, { d: 'M4 4v4.500h4.5' }] },
  rewind: { shapes: [{ d: 'M4.5 12a7.5 7.5 0 1 0 2.4-5.5' }, { d: 'M4.5 4v4h4' }, { text: '10' }] },
  forward: { shapes: [{ d: 'M19.5 12a7.5 7.5 0 1 1-2.4-5.5' }, { d: 'M19.5 4v4h-4' }, { text: '10' }] },
  volume: { shapes: [{ d: 'M4 9.500v5h3.500L12 18.500v-13L7.5 9.500H4Z', solid: true }, { d: 'M15.5 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11' }] },
  muted: { shapes: [{ d: 'M4 9.500v5h3.500L12 18.500v-13L7.5 9.500H4Z', solid: true }, { d: 'm16 9.5 5 5m0-5-5 5' }] },
  captions: { shapes: [{ box: [3, 5, 18, 14], corner: 2.5 }, { d: 'M10.5 10.500a2 2 0 1 0 0 3M17 10.500a2 2 0 1 0 0 3' }] },
  chapters: { shapes: [{ d: 'M9 6h11M9 12h11M9 18h11' }, { d: 'M4.5 6h.01M4.5 12h.01M4.5 18h.01', width: 2.8 }] },
  search: { shapes: [{ circle: [10.5, 10.5, 6] }, { d: 'm15 15 5 5' }] },
  quality: { shapes: [{ d: 'M4 7h9m5 0h2M4 17h2m5 0h9' }, { circle: [15.5, 7, 2.3] }, { circle: [8.5, 17, 2.3] }] },
  pip: { shapes: [{ box: [3, 5, 18, 14], corner: 2 }, { box: [12, 11.5, 6.5, 5], corner: 1, solid: true }] },
  fullscreen: { shapes: [{ d: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5' }] },
  exitFullscreen: { shapes: [{ d: 'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5' }] },
  fast: { fill: true, shapes: [{ d: 'M3 6.200v11.600c0 .7.800 1.100 1.400.7L12 13v4.800c0 .7.800 1.100 1.400.7l8.200-5.800c.500-.4.500-1.100 0-1.400l-8.200-5.800c-.6-.4-1.400 0-1.400.7V11L4.400 5.500C3.800 5.100 3 5.500 3 6.200Z' }] },
  backward: { fill: true, shapes: [{ d: 'M21 6.200v11.600c0 .7-.8 1.100-1.400.7L12 13v4.800c0 .7-.8 1.100-1.400.7l-8.200-5.800c-.5-.4-.5-1.100 0-1.400l8.200-5.800c.6-.4 1.400 0 1.400.7V11l7.600-5.500c.6-.4 1.400 0 1.400.7Z' }] },
  close: { shapes: [{ d: 'm6 6 12 12M18 6 6 18' }] },
  gift: { shapes: [{ box: [4, 11, 16, 9], corner: 1.5 }, { d: 'M3 7.500h18V11H3zM12 7.500V20M12 7.500C9.500 7.500 7.500 6.500 7.500 5S10.500 2.800 12 7.500c1.500-4.700 4.500-4 4.500-2.500S14.500 7.500 12 7.500Z' }] },
  check: { shapes: [{ d: 'm5 12.5 4.5 4.500L19 7.5' }] },
} satisfies Record<string, IconDrawing>;

export type IconName = keyof typeof icons;
