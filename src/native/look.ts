import { Platform, type TextStyle, type ViewStyle } from 'react-native';
import { readableOn } from '../core/style';
import type { OverlayPosition, StyleConfig } from '../core/types';

/** The style of the player as an app needs it: real colors and sizes instead of CSS variables. */
export interface Look {
  brand: string;
  onBrand: string;
  background: string;
  bar: string;
  /** For panels, where text has to stand out on every video. */
  panel: string;
  icons: string;
  progress: string;
  loader: string;
  font: TextStyle;
  button: number;
  frame: ViewStyle;
}

const FONTS: Record<Exclude<StyleConfig['font'], 'page' | 'system'>, string | undefined> = {
  rounded: Platform.select({ ios: 'ui-rounded', default: undefined }),
  serif: Platform.select({ ios: 'Georgia', default: 'serif' }),
  mono: Platform.select({ ios: 'Menlo', default: 'monospace' }),
};
const SHADOWS: Record<StyleConfig['shadow'], string | undefined> = {
  none: undefined, soft: '0px 8px 28px rgba(0, 0, 0, 0.2)', strong: '0px 18px 56px rgba(0, 0, 0, 0.45)',
};

/** Makes a #rgb or #rrggbb color see-through. Other notations stay as they are. */
export function withOpacity(color: string, percent: number): string {
  const short = color.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i);
  const hex = short ? `#${short.slice(1).map((digit) => digit + digit).join('')}` : color;
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return color;
  return `${hex}${Math.round((Math.min(100, Math.max(0, percent)) / 100) * 255).toString(16).padStart(2, '0')}`;
}

export function lookOf(style: StyleConfig): Look {
  const brand = style.brandColor ?? '#ffffff';
  const bar = style.controlsBackground ?? '#000000';
  const icons = style.controlsColor ?? readableOn(bar);
  const family = style.font === 'page' || style.font === 'system' ? undefined : FONTS[style.font];
  const shadow = SHADOWS[style.shadow];
  return {
    brand,
    onBrand: style.onBrandColor ?? readableOn(brand),
    background: style.background ?? '#000000',
    bar: withOpacity(bar, style.controlsOpacity),
    panel: withOpacity(bar, 95),
    icons,
    progress: style.progressColor ?? brand,
    loader: style.loaderColor ?? '#ffffff',
    font: family ? { fontFamily: family } : {},
    button: 44 * (style.controlSize / 100),
    frame: {
      borderRadius: style.radius,
      ...(style.borderWidth > 0 && { borderWidth: style.borderWidth, borderColor: style.borderColor }),
      ...(shadow && { boxShadow: shadow }),
    },
  };
}

/** Where something stands over the video, away from the buttons. */
export function placeOf(position: OverlayPosition): ViewStyle {
  if (position === 'center') return { top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' };
  const [vertical, horizontal] = position.split('-');
  return {
    ...(vertical === 'top' ? { top: 12 } : { bottom: 72 }),
    ...(horizontal === 'left' ? { left: 12, alignItems: 'flex-start' } : { right: 12, alignItems: 'flex-end' }),
  };
}
