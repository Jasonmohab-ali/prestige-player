import type { ReactNode } from 'react';
import { Loader, type ControlsConfig, type OverlayPosition, type PresetInput, type StyleConfig } from '../src';
import { PlayIcon } from '../src/react/icons';
import { setting, type Setting } from './SettingsFields';

const POSITIONS: Record<OverlayPosition, string> = { 'top-left': 'Top left', 'top-right': 'Top right', 'bottom-left': 'Bottom left', 'bottom-right': 'Bottom right', center: 'Middle' };
const BUTTONS: Record<keyof ControlsConfig, string> = {
  largePlay: 'Large start button', play: 'Play and pause', rewind: 'Back 10 seconds', forward: 'Forward 10 seconds', progress: 'Progress bar', time: 'Time',
  volume: 'Volume', speed: 'Speed', quality: 'Quality', chapters: 'Chapters', captions: 'Captions', pip: 'Picture in picture', fullscreen: 'Fullscreen',
};
const percent = { kind: 'range', min: 0, max: 100, step: 5, unit: '%' } as const;
const scale = (min: number, max: number) => ({ kind: 'range', min, max, step: 5, unit: '%' }) as const;
const auto = { kind: 'color', optional: true } as const;

const drawShape = (shape: string): ReactNode => <span className="pp-start" data-shape={shape}><PlayIcon /></span>;
const drawLoader = (loader: string): ReactNode => (loader === 'none' ? null : <Loader style={{ loader: loader as StyleConfig['loader'] }} label="" />);

/** The preview opens the registration screen while these settings are open. */
export const WEBINAR_LOOK = 'Webinar screens';

export const styleSections: Array<{ title: string; settings: Setting[] }> = [
  { title: 'Color and shape', settings: [
    setting('style', 'brandColor', 'Brand color', auto),
    setting('style', 'onBrandColor', 'Text on the brand color', auto),
    setting('style', 'radius', 'Player corner radius', { kind: 'range', min: 0, max: 48, unit: 'px' }),
    setting('style', 'borderWidth', 'Border width', { kind: 'range', min: 0, max: 12, unit: 'px' }),
    setting('style', 'borderColor', 'Border color', { kind: 'color' }, { when: ({ style }) => style.borderWidth > 0 }),
    setting('style', 'shadow', 'Shadow', { kind: 'choice', options: { none: 'None', soft: 'Soft', strong: 'Strong' } }),
    setting('style', 'background', 'Background behind the video', auto),
    setting('style', 'glow', 'Glow in the empty space', { kind: 'toggle' }, { help: 'Fills the space next to an upright or wide video with its own blurred colors. Not for YouTube, Loom and Vimeo.' }),
    setting('style', 'font', 'Font', { kind: 'choice', options: { page: 'Same as website', system: 'Sharp', rounded: 'Round', serif: 'Serif', mono: 'Typewriter' } }),
  ] },
  { title: 'Start screen', settings: [
    setting('style', 'playShape', 'Start button shape', { kind: 'choice', draw: drawShape, options: { circle: 'Round', rounded: 'Rounded', square: 'Square', wide: 'Wide', plain: 'Plain' } }),
    setting('style', 'playSize', 'Size', scale(50, 200)),
    setting('style', 'playColor', 'Button color', auto),
    setting('style', 'playIconColor', 'Triangle color', auto),
    setting('style', 'playPulse', 'Pulse the button', { kind: 'toggle' }, { when: ({ style }) => style.playShape !== 'plain' }),
    setting('style', 'posterDim', 'Darken the picture', { ...percent, max: 80 }),
    setting('style', 'showTitle', 'Title over the picture', { kind: 'toggle' }),
  ] },
  { title: 'Loading indicator', settings: [
    setting('style', 'loader', 'Type', { kind: 'choice', draw: drawLoader, options: { ring: 'Ring', dots: 'Dots', bars: 'Bars', pulse: 'Pulse', image: 'Own image', none: 'None' } }),
    setting('style', 'loaderImage', 'Own image', { kind: 'image' }, { when: ({ style }) => style.loader === 'image', help: 'Your logo or an animated gif, up to 1 MB.' }),
    setting('style', 'loaderColor', 'Color', auto, { when: ({ style }) => !['image', 'none'].includes(style.loader) }),
    setting('style', 'loaderSize', 'Size', scale(50, 300), { when: ({ style }) => style.loader !== 'none' }),
  ] },
  { title: WEBINAR_LOOK, settings: [
    setting('webinar', 'theme', 'Base', { kind: 'choice', options: { dark: 'Black', light: 'White' } }),
    setting('webinar', 'layout', 'Layout', { kind: 'choice', options: { split: 'Two columns', center: 'Centered' } }),
    setting('webinar', 'logo', 'Logo', { kind: 'image' }, { help: 'Empty: the logo of the player.' }),
    setting('webinar', 'backgroundImage', 'Photo behind it', { kind: 'image' }, { help: 'Is toned down so the text stays readable.' }),
    setting('webinar', 'background', 'Background color', auto),
    setting('webinar', 'color', 'Text color', auto),
    setting('webinar', 'buttonColor', 'Button color', auto),
    setting('webinar', 'buttonTextColor', 'Text on the button', auto),
    setting('webinar', 'radius', 'Corner radius', { kind: 'range', min: 0, max: 30, unit: 'px' }),
    setting('webinar', 'timer', 'Timer', { kind: 'choice', options: { plain: 'Large figures', boxes: 'Boxes', clock: 'Clock' } }),
    setting('webinar', 'timerColor', 'Timer color', auto),
  ] },
  { title: 'Control bar', settings: [
    setting('style', 'controlsBackground', 'Bar color', auto),
    setting('style', 'controlsOpacity', 'Bar opacity', percent, { when: ({ style }) => Boolean(style.controlsBackground) }),
    setting('style', 'controlsColor', 'Button color', auto),
    setting('style', 'progressColor', 'Progress color', auto),
    setting('style', 'progressHeight', 'Progress thickness', { kind: 'range', min: 2, max: 14, unit: 'px' }),
    setting('style', 'controlSize', 'Button size', scale(80, 140)),
    setting('style', 'controlsRadius', 'Corner radius of buttons and menus', { kind: 'range', min: 0, max: 24, unit: 'px' }),
    setting('behavior', 'mostWatched', 'Most watched parts', { kind: 'toggle' }, { help: 'A graph above the timeline, made from real views. Shows from 20 views on.' }),
    setting('behavior', 'timeDisplay', 'Time', { kind: 'choice', options: { remaining: 'Remaining', elapsed: 'Elapsed' } }),
  ] },
  { title: 'Buttons', settings: Object.entries(BUTTONS).map(([key, label]) => setting('controls', key as keyof ControlsConfig, label, { kind: 'toggle' })) },
  { title: 'Logo', settings: [
    setting('style', 'logo', 'Logo', { kind: 'image' }),
    setting('style', 'logoLink', 'Link behind the logo', { kind: 'text', type: 'url', placeholder: 'https://…' }, { when: ({ style }) => Boolean(style.logo) }),
    setting('style', 'logoPosition', 'Position', { kind: 'choice', options: POSITIONS }, { when: ({ style }) => Boolean(style.logo) }),
    setting('style', 'logoSize', 'Width', { kind: 'range', min: 30, max: 320, step: 5, unit: 'px' }, { when: ({ style }) => Boolean(style.logo) }),
    setting('style', 'logoOpacity', 'Opacity', percent, { when: ({ style }) => Boolean(style.logo) }),
  ] },
  { title: 'Watermark', settings: [
    setting('watermark', 'enabled', 'Show watermark', { kind: 'toggle' }, { help: 'Stays over the video while it plays, also in fullscreen.' }),
    ...[
      setting('watermark', 'text', 'Text', { kind: 'text' }, { help: 'May contain {email}, {name}, {id}, {date} and {domain}. Your website has to pass in the viewer details.' }),
      setting('watermark', 'image', 'Image', { kind: 'image' }),
      setting('watermark', 'position', 'Position', { kind: 'choice', options: { alternate: 'Changes corner', ...POSITIONS } }),
      setting('watermark', 'size', 'Size', scale(50, 400)),
      setting('watermark', 'opacity', 'Opacity', percent),
      setting('watermark', 'color', 'Text color', { kind: 'color' }),
      setting('watermark', 'background', 'Box behind the text', { kind: 'color' }),
    ].map((item) => ({ ...item, when: ({ watermark }: { watermark: { enabled: boolean } }) => watermark.enabled })),
    setting('watermark', 'interval', 'Moves every', { kind: 'range', min: 2, max: 60, unit: ' s' }, { when: ({ watermark }) => watermark.enabled && watermark.position === 'alternate' }),
  ] },
  { title: 'Captions', settings: [
    setting('behavior', 'captionsOnByDefault', 'On by default', { kind: 'toggle' }),
    setting('search', 'enabled', 'Search in captions', { kind: 'toggle' }),
    setting('style', 'captionStyle', 'Background', { kind: 'choice', options: { default: 'Behind the text', full: 'Full width' } }),
    setting('style', 'captionBackground', 'Background color', { kind: 'color' }),
    setting('style', 'captionColor', 'Text color', { kind: 'color' }),
    setting('style', 'captionSize', 'Text size', scale(70, 200)),
  ] },
  { title: 'Behavior', settings: [
    setting('behavior', 'autoHide', 'Hide buttons while watching', { kind: 'toggle' }),
    setting('behavior', 'touchGestures', 'Gestures on a touch screen', { kind: 'toggle' }, { help: 'Double tap to skip, swipe to seek, hold for double speed.' }),
    setting('behavior', 'savePosition', 'Resume where the viewer left off', { kind: 'toggle' }),
    setting('behavior', 'stickyOnScroll', 'Stay visible in the corner when scrolling', { kind: 'toggle' }),
    setting('behavior', 'focusMode', 'Pause when the player is out of view', { kind: 'toggle' }),
    setting('behavior', 'noSkipAhead', 'No skipping ahead', { kind: 'toggle' }, { help: 'Viewers can go back, but not past the point they have watched.' }),
    setting('behavior', 'onEnd', 'At the end', { kind: 'choice', options: { stop: 'Stop', restart: 'Back to start', loop: 'Repeat' } }),
    setting('behavior', 'hideYoutubeUi', 'Crop the YouTube title and logo out of view', { kind: 'toggle' }, { help: "Read YouTube's terms first; they may object to this." }),
  ] },
];

/** Starting points for a new style. Everything can be changed after choosing. */
export const themes: Record<string, { name: string; config: PresetInput }> = {
  classic: { name: 'Black', config: { style: { brandColor: '#ffffff' } } },
  soft: { name: 'Soft', config: { skin: 'pill', style: { brandColor: '#7a4fd6', radius: 28, playShape: 'rounded', font: 'rounded', loader: 'dots', controlsRadius: 20, progressHeight: 7 } } },
  sharp: { name: 'Sharp', config: { skin: 'basic', style: { brandColor: '#ffffff', radius: 0, playShape: 'square', loader: 'bars', controlsRadius: 0, controlsBackground: '#000000', progressHeight: 3 } } },
  light: { name: 'White', config: { skin: 'stacked', style: { brandColor: '#000000', borderWidth: 1, borderColor: '#d9d9d9', controlsBackground: '#ffffff', controlsColor: '#000000', progressColor: '#000000' }, webinar: { theme: 'light' } } },
  business: { name: 'Business', config: { skin: 'business', style: { brandColor: '#14506b', radius: 4, playShape: 'wide', loader: 'bars' } } },
  opvallend: { name: 'Bold', config: { style: { brandColor: '#ffd21f', radius: 18, playShape: 'wide', playSize: 130, playPulse: true, borderWidth: 5, borderColor: '#ffd21f', loader: 'pulse', loaderColor: '#ffd21f', progressColor: '#ffd21f', progressHeight: 8 } } },
};
