import { createElement, type ComponentType } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { findPlayer } from '../core/controller';
import { googleAnalytics, reportTo } from '../core/analytics';
import { Playlist, type PlaylistProps } from '../react/Playlist';
import { Popup, type PopupProps } from '../react/Popup';
import { PrestigePlayer, type PrestigePlayerProps } from '../react/PrestigePlayer';
import { RemotePlayer, type RemotePlayerProps } from '../react/RemotePlayer';
import { VideoReport } from '../react/VideoReport';
import styles from '../styles.css?inline';

const roots = new WeakMap<Element, Root>();

function addStyles(): void {
  if (document.getElementById('prestige-player-styles')) return;
  const element = document.createElement('style');
  element.id = 'prestige-player-styles';
  element.textContent = styles;
  // Vooraan, zodat eigen stijlen van de pagina voorrang houden.
  document.head.prepend(element);
}

function render<P extends object>(target: Element | string, component: ComponentType<P>, props: P): () => void {
  const element = typeof target === 'string' ? document.querySelector(target) : target;
  if (!element) throw new Error(`Geen element gevonden voor ${String(target)}`);
  addStyles();
  const root = roots.get(element) ?? createRoot(element);
  roots.set(element, root);
  root.render(createElement(component, props));
  return () => {
    root.unmount();
    roots.delete(element);
  };
}

export const mount = (target: Element | string, props: PrestigePlayerProps) => render(target, PrestigePlayer, props);
export const mountRemote = (target: Element | string, props: RemotePlayerProps) => render(target, RemotePlayer, props);
export const mountPlaylist = (target: Element | string, props: PlaylistProps) => render(target, Playlist, props);
export const mountPopup = (target: Element | string, props: Omit<PopupProps, 'children'>) => render(target, Popup, props);
export const mountReport = (target: Element | string, props: Parameters<typeof VideoReport>[0]) => render(target, VideoReport, props);
export { findPlayer, googleAnalytics, reportTo };

/**
 * Leest <prestige-player src="..." preset="course" autoplay>. Uitgebreide instellingen mogen als JSON in "config".
 * <prestige-player media="les-1"> haalt de video uit het beheer op de server waar dit bestand vandaan komt.
 */
class PrestigePlayerElement extends HTMLElement {
  static observedAttributes = ['media', 'server', 'src', 'title', 'poster', 'preset', 'aspect-ratio', 'config'];
  private stop: (() => void) | null = null;

  connectedCallback() {
    this.style.display ||= 'block';
    this.draw();
  }

  disconnectedCallback() {
    this.stop?.();
    this.stop = null;
  }

  attributeChangedCallback() {
    if (this.isConnected && this.stop) this.draw();
  }

  private draw() {
    const text = (name: string) => this.getAttribute(name) ?? undefined;
    const config = text('config');
    const src = text('src');
    const title = text('title');
    const poster = text('poster');
    const preset = text('preset');
    const aspectRatio = text('aspect-ratio');
    const media = text('media');
    const props: PrestigePlayerProps = {
      ...(config && (JSON.parse(config) as PrestigePlayerProps)),
      ...(src && { src }), ...(title && { title }), ...(poster && { poster }), ...(preset && { preset }), ...(aspectRatio && { aspectRatio }),
      ...(this.hasAttribute('autoplay') && { autoplay: true }),
      ...(this.hasAttribute('muted-preview') && { mutedPreview: true }),
    };
    this.stop = media ? mountRemote(this, { ...props, id: media, server: text('server') ?? new URL(import.meta.url).origin }) : mount(this, props);
  }
}

if (!customElements.get('prestige-player')) customElements.define('prestige-player', PrestigePlayerElement);

// Tijdlinks in gewone HTML: <a href="#" data-prestige-seek="1:20">1:20</a>
document.addEventListener('click', (event) => {
  const link = (event.target as Element | null)?.closest<HTMLElement>('[data-prestige-seek]');
  if (!link) return;
  event.preventDefault();
  findPlayer(link.dataset.prestigeVideo)?.jump(link.dataset.prestigeSeek ?? '0');
});
