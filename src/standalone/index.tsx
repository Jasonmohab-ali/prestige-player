import { createElement, type ComponentType } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { findPlayer } from '../core/controller';
import { reportTo } from '../core/analytics';
import { appDetails, forwardToApp, sendAppHeaders } from '../core/app-frame';
import { forwardToPage, measureFrames } from '../core/frames';
import { googleAnalytics, googleTagManager, metaPixel } from '../core/measure';
import { claimSeat } from '../core/seat';
import type { AnalyticsAdapter } from '../core/types';
import { Playlist, type PlaylistProps } from '../react/Playlist';
import { Popup, type PopupProps } from '../react/Popup';
import { PrestigePlayer, type PrestigePlayerProps } from '../react/PrestigePlayer';
import { RemotePlayer, type RemotePlayerProps } from '../react/RemotePlayer';
import { RemotePlaylist, type RemotePlaylistProps } from '../react/RemotePlaylist';
import { VideoReport } from '../react/VideoReport';
import styles from '../styles.css?inline';
import { pageTags } from './page-tags';

const roots = new WeakMap<Element, Root>();

function addStyles(): void {
  if (document.getElementById('prestige-player-styles')) return;
  const element = document.createElement('style');
  element.id = 'prestige-player-styles';
  element.textContent = styles;
  // At the front, so the page's own styles keep priority.
  document.head.prepend(element);
}

function render<P extends object>(target: Element | string, component: ComponentType<P>, props: P): () => void {
  const element = typeof target === 'string' ? document.querySelector(target) : target;
  if (!element) throw new Error(`No element found for ${String(target)}`);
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
export const mountRemotePlaylist = (target: Element | string, props: RemotePlaylistProps) => render(target, RemotePlaylist, props);
export const mountPopup = (target: Element | string, props: Omit<PopupProps, 'children'>) => render(target, Popup, props);
export const mountReport = (target: Element | string, props: Parameters<typeof VideoReport>[0]) => render(target, VideoReport, props);
export { appDetails, claimSeat, findPlayer, forwardToApp, forwardToPage, googleAnalytics, googleTagManager, measureFrames, metaPixel, pageTags, reportTo, sendAppHeaders };

/** Names for the "analytics" attribute. */
const TAGS: Record<string, AnalyticsAdapter> = { 'google-analytics': googleAnalytics(), 'google-tag-manager': googleTagManager(), 'meta-pixel': metaPixel() };

function namedTags(names: string): AnalyticsAdapter[] {
  return names.split(/[\s,]+/).filter(Boolean).flatMap((name) => {
    const adapter = TAGS[name];
    if (!adapter) console.error(`Prestige Player: "${name}" is not a choice for analytics. Use ${Object.keys(TAGS).join(', ')}.`);
    return adapter ? [adapter] : [];
  });
}

/**
 * Reads <prestige-player src="..." preset="course" autoplay>. Detailed settings may be JSON in "config".
 * <prestige-player media="lesson-1"> fetches the video from the admin on the server this file comes from.
 * <prestige-player playlist="course"> does the same for a whole playlist.
 * analytics="google-analytics meta-pixel" measures with the tags that are already on the page.
 */
class PrestigePlayerElement extends HTMLElement {
  static observedAttributes = ['media', 'playlist', 'server', 'src', 'title', 'poster', 'preset', 'aspect-ratio', 'config', 'analytics'];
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
    const playlist = text('playlist');
    const analytics = namedTags(text('analytics') ?? '');
    const server = text('server') ?? new URL(import.meta.url).origin;
    const props: PrestigePlayerProps = {
      ...(config && (JSON.parse(config) as PrestigePlayerProps)),
      ...(src && { src }), ...(title && { title }), ...(poster && { poster }), ...(preset && { preset }), ...(aspectRatio && { aspectRatio }),
      ...(this.hasAttribute('autoplay') && { autoplay: true }),
      ...(this.hasAttribute('muted-preview') && { mutedPreview: true }),
      ...(analytics.length > 0 && { analytics }),
    };
    this.stop = playlist ? mountRemotePlaylist(this, { id: playlist, server, analytics }) : media ? mountRemote(this, { ...props, id: media, server }) : mount(this, props);
  }
}

if (!customElements.get('prestige-player')) customElements.define('prestige-player', PrestigePlayerElement);

// Timestamps in plain HTML: <a href="#" data-prestige-seek="1:20">1:20</a>
document.addEventListener('click', (event) => {
  const link = (event.target as Element | null)?.closest<HTMLElement>('[data-prestige-seek]');
  if (!link) return;
  event.preventDefault();
  findPlayer(link.dataset.prestigeVideo)?.jump(link.dataset.prestigeSeek ?? '0');
});
