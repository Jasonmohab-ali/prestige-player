import type { ReactNode } from 'react';
import { Loader, type ControlsConfig, type OverlayPosition, type PresetInput, type StyleConfig } from '../src';
import { PlayIcon } from '../src/react/icons';
import { setting, type Setting } from './SettingsFields';

const POSITIONS: Record<OverlayPosition, string> = { 'top-left': 'Linksboven', 'top-right': 'Rechtsboven', 'bottom-left': 'Linksonder', 'bottom-right': 'Rechtsonder', center: 'Midden' };
const BUTTONS: Record<keyof ControlsConfig, string> = {
  largePlay: 'Grote startknop', play: 'Afspelen en pauzeren', rewind: '10 seconden terug', forward: '10 seconden vooruit', progress: 'Voortgangsbalk', time: 'Tijd',
  volume: 'Volume', speed: 'Snelheid', quality: 'Kwaliteit', chapters: 'Hoofdstukken', captions: 'Ondertitels', pip: 'Klein venster', fullscreen: 'Volledig scherm',
};
const percent = { kind: 'range', min: 0, max: 100, step: 5, unit: '%' } as const;
const scale = (min: number, max: number) => ({ kind: 'range', min, max, step: 5, unit: '%' }) as const;
const auto = { kind: 'color', optional: true } as const;

const drawShape = (shape: string): ReactNode => <span className="pp-start" data-shape={shape}><PlayIcon /></span>;
const drawLoader = (loader: string): ReactNode => (loader === 'none' ? null : <Loader style={{ loader: loader as StyleConfig['loader'] }} label="" />);

export const styleSections: Array<{ title: string; settings: Setting[] }> = [
  { title: 'Kleur en vorm', settings: [
    setting('style', 'brandColor', 'Merkkleur', auto),
    setting('style', 'onBrandColor', 'Tekst op de merkkleur', auto),
    setting('style', 'radius', 'Ronding van de speler', { kind: 'range', min: 0, max: 48, unit: 'px' }),
    setting('style', 'borderWidth', 'Dikte van de rand', { kind: 'range', min: 0, max: 12, unit: 'px' }),
    setting('style', 'borderColor', 'Kleur van de rand', { kind: 'color' }, { when: ({ style }) => style.borderWidth > 0 }),
    setting('style', 'shadow', 'Schaduw', { kind: 'choice', options: { none: 'Geen', soft: 'Zacht', strong: 'Sterk' } }),
    setting('style', 'background', 'Achtergrond achter de video', auto),
    setting('style', 'font', 'Lettertype', { kind: 'choice', options: { page: 'Zoals de website', system: 'Strak', rounded: 'Rond', serif: 'Met schreef', mono: 'Typemachine' } }),
  ] },
  { title: 'Startscherm', settings: [
    setting('style', 'playShape', 'Vorm van de startknop', { kind: 'choice', draw: drawShape, options: { circle: 'Rond', rounded: 'Afgerond', square: 'Vierkant', wide: 'Breed', plain: 'Los' } }),
    setting('style', 'playSize', 'Grootte', scale(50, 200)),
    setting('style', 'playColor', 'Kleur van de knop', auto),
    setting('style', 'playIconColor', 'Kleur van het driehoekje', auto),
    setting('style', 'playPulse', 'Knop laten pulseren', { kind: 'toggle' }, { when: ({ style }) => style.playShape !== 'plain' }),
    setting('style', 'posterDim', 'Beeld donkerder maken', { ...percent, max: 80 }),
    setting('style', 'showTitle', 'Titel over het beeld', { kind: 'toggle' }),
  ] },
  { title: 'Laadsymbool', settings: [
    setting('style', 'loader', 'Soort', { kind: 'choice', draw: drawLoader, options: { ring: 'Ring', dots: 'Stippen', bars: 'Balkjes', pulse: 'Golf', image: 'Eigen beeld', none: 'Geen' } }),
    setting('style', 'loaderImage', 'Eigen beeld', { kind: 'image' }, { when: ({ style }) => style.loader === 'image', help: 'Je logo of een bewegende gif, tot 1 MB.' }),
    setting('style', 'loaderColor', 'Kleur', auto, { when: ({ style }) => !['image', 'none'].includes(style.loader) }),
    setting('style', 'loaderSize', 'Grootte', scale(50, 300), { when: ({ style }) => style.loader !== 'none' }),
  ] },
  { title: 'Bedieningsbalk', settings: [
    setting('style', 'controlsBackground', 'Kleur van de balk', auto),
    setting('style', 'controlsOpacity', 'Dekking van de balk', percent, { when: ({ style }) => Boolean(style.controlsBackground) }),
    setting('style', 'controlsColor', 'Kleur van de knoppen', auto),
    setting('style', 'progressColor', 'Kleur van de voortgang', auto),
    setting('style', 'progressHeight', 'Dikte van de voortgang', { kind: 'range', min: 2, max: 14, unit: 'px' }),
    setting('style', 'controlSize', 'Grootte van de knoppen', scale(80, 140)),
    setting('style', 'controlsRadius', "Ronding van knoppen en menu's", { kind: 'range', min: 0, max: 24, unit: 'px' }),
    setting('behavior', 'timeDisplay', 'Tijd', { kind: 'choice', options: { remaining: 'Resterend', elapsed: 'Verstreken' } }),
  ] },
  { title: 'Knoppen', settings: Object.entries(BUTTONS).map(([key, label]) => setting('controls', key as keyof ControlsConfig, label, { kind: 'toggle' })) },
  { title: 'Logo', settings: [
    setting('style', 'logo', 'Logo', { kind: 'image' }),
    setting('style', 'logoLink', 'Link achter het logo', { kind: 'text', type: 'url', placeholder: 'https://…' }, { when: ({ style }) => Boolean(style.logo) }),
    setting('style', 'logoPosition', 'Plaats', { kind: 'choice', options: POSITIONS }, { when: ({ style }) => Boolean(style.logo) }),
    setting('style', 'logoSize', 'Breedte', { kind: 'range', min: 30, max: 320, step: 5, unit: 'px' }, { when: ({ style }) => Boolean(style.logo) }),
    setting('style', 'logoOpacity', 'Dekking', percent, { when: ({ style }) => Boolean(style.logo) }),
  ] },
  { title: 'Watermerk', settings: [
    setting('watermark', 'enabled', 'Watermerk tonen', { kind: 'toggle' }, { help: 'Staat over de video zodra hij speelt, ook op volledig scherm.' }),
    ...[
      setting('watermark', 'text', 'Tekst', { kind: 'text' }, { help: 'Mag {email}, {name}, {id}, {date} en {domain} bevatten. Gegevens van de kijker moet je website meegeven.' }),
      setting('watermark', 'image', 'Afbeelding', { kind: 'image' }),
      setting('watermark', 'position', 'Plaats', { kind: 'choice', options: { alternate: 'Wisselt van hoek', ...POSITIONS } }),
      setting('watermark', 'size', 'Grootte', scale(50, 400)),
      setting('watermark', 'opacity', 'Dekking', percent),
      setting('watermark', 'color', 'Tekstkleur', { kind: 'color' }),
      setting('watermark', 'background', 'Vlak achter de tekst', { kind: 'color' }),
    ].map((item) => ({ ...item, when: ({ watermark }: { watermark: { enabled: boolean } }) => watermark.enabled })),
    setting('watermark', 'interval', 'Verspringt elke', { kind: 'range', min: 2, max: 60, unit: ' s' }, { when: ({ watermark }) => watermark.enabled && watermark.position === 'alternate' }),
  ] },
  { title: 'Ondertitels', settings: [
    setting('behavior', 'captionsOnByDefault', 'Standaard aan', { kind: 'toggle' }),
    setting('search', 'enabled', 'Zoeken in ondertitels', { kind: 'toggle' }),
    setting('style', 'captionStyle', 'Achtergrond', { kind: 'choice', options: { default: 'Achter de tekst', full: 'Hele breedte' } }),
    setting('style', 'captionBackground', 'Kleur van de achtergrond', { kind: 'color' }),
    setting('style', 'captionColor', 'Tekstkleur', { kind: 'color' }),
    setting('style', 'captionSize', 'Tekstgrootte', scale(70, 200)),
  ] },
  { title: 'Gedrag', settings: [
    setting('behavior', 'autoHide', 'Knoppen verbergen tijdens het kijken', { kind: 'toggle' }),
    setting('behavior', 'savePosition', 'Verder kijken waar de kijker was', { kind: 'toggle' }),
    setting('behavior', 'stickyOnScroll', 'Meebewegen in de hoek bij scrollen', { kind: 'toggle' }),
    setting('behavior', 'focusMode', 'Pauzeren als de speler uit beeld is', { kind: 'toggle' }),
    setting('behavior', 'onEnd', 'Aan het einde', { kind: 'choice', options: { stop: 'Stoppen', restart: 'Naar begin', loop: 'Herhalen' } }),
    setting('behavior', 'hideYoutubeUi', 'Titel en logo van YouTube buiten beeld snijden', { kind: 'toggle' }, { help: 'Lees eerst de voorwaarden van YouTube; zij kunnen hier bezwaar tegen maken.' }),
  ] },
];

/** Vertrekpunten voor een nieuwe stijl. Na het kiezen is alles aan te passen. */
export const themes: Record<string, { name: string; config: PresetInput }> = {
  klassiek: { name: 'Klassiek', config: { style: { brandColor: '#b3203f' } } },
  zacht: { name: 'Zacht', config: { skin: 'pill', style: { brandColor: '#7a4fd6', radius: 28, playShape: 'rounded', font: 'rounded', loader: 'dots', controlsRadius: 20, progressHeight: 7 } } },
  strak: { name: 'Strak', config: { skin: 'basic', style: { brandColor: '#ffffff', radius: 0, playShape: 'square', loader: 'bars', controlsRadius: 0, controlsBackground: '#000000', progressHeight: 3 } } },
  licht: { name: 'Licht', config: { skin: 'stacked', style: { brandColor: '#1f5fbf', radius: 14, borderWidth: 1, borderColor: '#cdd6e0', shadow: 'soft', controlsBackground: '#ffffff', controlsColor: '#16202c', progressColor: '#1f5fbf' } } },
  zakelijk: { name: 'Zakelijk', config: { skin: 'business', style: { brandColor: '#14506b', radius: 4, playShape: 'wide', loader: 'bars' } } },
  opvallend: { name: 'Opvallend', config: { style: { brandColor: '#ffd21f', radius: 18, playShape: 'wide', playSize: 130, playPulse: true, borderWidth: 5, borderColor: '#ffd21f', loader: 'pulse', loaderColor: '#ffd21f', progressColor: '#ffd21f', progressHeight: 8 } } },
};
