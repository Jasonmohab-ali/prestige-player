import type { ReactElement } from 'react';
import { Linking, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { EVENT_MESSAGE, FULLSCREEN_MESSAGE, packDetails } from '../core/app-frame';
import { isPlayerEvent } from '../core/frames';
import type { AnalyticsAdapter, PlayerEvent, Viewer } from '../core/types';
import { usePrestigeSettings } from '../react/context';
import { phonePlatform } from './platform';
import { ratioOf } from './PrestigePlayer';

export interface PlayerPageProps {
  /** Id in the admin. */
  id: string;
  /** Address of the Prestige server, for example https://video.yourdomain.com. */
  server: string;
  /** The id belongs to a playlist. */
  playlist?: boolean;
  viewer?: Viewer;
  /** Go along with every request to the Prestige server, for example to let a member watch. */
  headers?: Record<string, string>;
  /** Hears the events. The page reports to the admin by itself. */
  analytics?: AnalyticsAdapter[];
  onEvent?: (event: PlayerEvent) => void;
  /** The page wants the whole screen. On an iPhone it only gets the space you give it, so make the player larger here. */
  onFullscreen?: (on: boolean) => void;
  aspectRatio?: string;
  style?: StyleProp<ViewStyle>;
}

/** Links that make sense outside the app. Anything else, such as an app that a page tries to open, is left alone. */
function openOutside(url: string): void {
  if (/^(https?|mailto|tel):/i.test(url)) void Linking.openURL(url).catch(() => { /* No app on the phone for this link. */ });
}

/** The player page of the Prestige server, with everything a website can do: YouTube, copy-locked videos, webinars, forms and offers. */
export function PlayerPage({ id, server, playlist, viewer, headers, analytics, onEvent, onFullscreen, aspectRatio, style }: PlayerPageProps): ReactElement {
  const settings = usePrestigeSettings();
  const watching = viewer ?? settings.viewer;
  const page = `${server.replace(/\/+$/, '')}/${playlist ? 'embed-list' : 'embed'}/${encodeURIComponent(id)}`;

  const onMessage = ({ nativeEvent }: WebViewMessageEvent) => {
    let message: { type?: unknown; event?: unknown; on?: unknown };
    try {
      message = JSON.parse(nativeEvent.data) as typeof message;
    } catch {
      return;
    }
    if (message.type === FULLSCREEN_MESSAGE) onFullscreen?.(message.on === true);
    if (message.type !== EVENT_MESSAGE || !isPlayerEvent(message.event)) return;
    onEvent?.(message.event);
    for (const adapter of analytics ?? settings.analytics) adapter.onEvent?.(message.event);
  };

  return (
    <View style={[styles.page, { aspectRatio: ratioOf(aspectRatio) }, style]}>
      <WebView testID="prestige-page" source={{ uri: page, ...(headers && { headers }) }} style={styles.view}
        injectedJavaScriptObject={packDetails({ platform: phonePlatform(), ...(watching && { viewer: watching }), ...(headers && { headers }) })}
        // Android only passes the object above to a new page together with a script.
        injectedJavaScriptBeforeContentLoaded="true;"
        onMessage={onMessage} allowsInlineMediaPlayback mediaPlaybackRequiresUserAction={false} allowsFullscreenVideo allowsPictureInPictureMediaPlayback
        scrollEnabled={playlist ?? false} bounces={false} setSupportMultipleWindows
        onOpenWindow={({ nativeEvent }) => openOutside(nativeEvent.targetUrl)}
        onShouldStartLoadWithRequest={({ url, isTopFrame }) => {
          // Players of YouTube and others load in a frame inside the page.
          if (isTopFrame === false || url === 'about:blank' || url.split(/[?#]/)[0] === page) return true;
          openOutside(url);
          return false;
        }} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { width: '100%', overflow: 'hidden', backgroundColor: '#000000' },
  view: { flex: 1, backgroundColor: 'transparent' },
});
