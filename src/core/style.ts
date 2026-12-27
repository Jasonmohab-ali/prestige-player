import type { StyleConfig } from './types';

const FONTS: Record<Exclude<StyleConfig['font'], 'page'>, string> = {
  system: 'system-ui, sans-serif',
  rounded: "ui-rounded, 'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Quicksand, Nunito, system-ui, sans-serif",
  serif: "ui-serif, Charter, 'Iowan Old Style', Georgia, serif",
  mono: "ui-monospace, 'Cascadia Code', Menlo, Consolas, monospace",
};
const SHADOWS: Record<StyleConfig['shadow'], string | null> = {
  none: null, soft: '0 8px 28px rgb(0 0 0 / .2)', strong: '0 18px 56px rgb(0 0 0 / .45)',
};

function channels(color: string): [number, number, number] | null {
  const short = color.trim().match(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i);
  const hex = short ? `#${short.slice(1).map((digit) => digit + digit).join('')}` : color.trim();
  const match = hex.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  return match ? [parseInt(match[1]!, 16), parseInt(match[2]!, 16), parseInt(match[3]!, 16)] : null;
}

function luminance(color: string): number | null {
  const parts = channels(color)?.map((value) => {
    const share = value / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  });
  return parts ? 0.2126 * parts[0]! + 0.7152 * parts[1]! + 0.0722 * parts[2]! : null;
}

/** Chooses black or white, whichever reads best on the background. */
export function readableOn(background: string): string {
  const light = luminance(background);
  return light !== null && (light + 0.05) / 0.05 > 1.05 / (light + 0.05) ? '#000000' : '#ffffff';
}

/** Whether a shape in one color stands out on the other. */
export function standsOut(color: string, background: string): boolean {
  const [one, two] = [luminance(color), luminance(background)];
  return one === null || two === null || (Math.max(one, two) + 0.05) / (Math.min(one, two) + 0.05) >= 1.5;
}

/** Turns the style into CSS variables. Anything not set keeps its value from styles.css. */
export function styleVariables(style: StyleConfig): Record<string, string> {
  const border = style.borderWidth > 0 ? `0 0 0 ${style.borderWidth}px ${style.borderColor}` : null;
  const frame = [border, SHADOWS[style.shadow]].filter(Boolean).join(', ');
  const bar = style.controlsBackground;
  const values: Record<string, string | undefined | false> = {
    '--pp-radius': `${style.radius}px`,
    '--pp-brand': style.brandColor,
    '--pp-on-brand': style.onBrandColor ?? (style.brandColor && readableOn(style.brandColor)),
    '--pp-background': style.background,
    '--pp-frame': frame,
    '--pp-font': style.font === 'page' ? undefined : FONTS[style.font],
    '--pp-bar': bar && `color-mix(in srgb, ${bar} ${style.controlsOpacity}%, transparent)`,
    '--pp-bar-solid': bar,
    '--pp-icons': style.controlsColor ?? (bar && readableOn(bar)),
    '--pp-progress': style.progressColor,
    '--pp-progress-height': `${style.progressHeight}px`,
    '--pp-control-scale': String(style.controlSize / 100),
    '--pp-control-radius': `${style.controlsRadius}px`,
    '--pp-play-scale': String(style.playSize / 100),
    '--pp-play': style.playColor,
    '--pp-play-icon': style.playIconColor ?? (style.playColor && readableOn(style.playColor)),
    '--pp-dim': style.posterDim > 0 && `rgb(0 0 0 / ${style.posterDim}%)`,
    '--pp-loader': style.loaderColor,
    '--pp-loader-scale': String(style.loaderSize / 100),
    '--pp-logo-width': `${style.logoSize}px`,
    '--pp-logo-opacity': String(style.logoOpacity / 100),
    '--pp-caption-bg': style.captionBackground,
    '--pp-caption-color': style.captionColor,
    '--pp-caption-scale': String(style.captionSize / 100),
  };
  return Object.fromEntries(Object.entries(values).filter((entry): entry is [string, string] => Boolean(entry[1])));
}
