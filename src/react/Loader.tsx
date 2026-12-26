import type { StyleConfig } from '../core/types';

const PARTS = { ring: 0, dots: 3, bars: 4, pulse: 2, image: 0, none: 0 } satisfies Record<StyleConfig['loader'], number>;

/** Loading indicator. "none" draws nothing, but still tells a screen reader about loading. */
export function Loader({ style, label }: { style: Pick<StyleConfig, 'loader' | 'loaderImage'>; label: string }) {
  const kind = style.loader === 'image' && !style.loaderImage ? 'ring' : style.loader;
  return (
    <span className="pp-loader" data-kind={kind} role="status">
      {kind === 'image' && <img src={style.loaderImage} alt="" />}
      {Array.from({ length: PARTS[kind] }, (_, index) => <i key={index} />)}
      <span className="pp-sr">{label}</span>
    </span>
  );
}
