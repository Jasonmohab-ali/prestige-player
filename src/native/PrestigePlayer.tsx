import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { Modal, StatusBar, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import type { VideoPlayer } from 'expo-video';
import { BaseController } from '../core/base-controller';
import { resolveChapters } from '../core/chapters';
import { mergePresets } from '../core/presets';
import { defaultPoster, sourceKey } from '../core/source';
import type { AnalyticsAdapter, MediaItem, PlayerEvent, Viewer } from '../core/types';
import { useLabels, usePrestigeSettings } from '../react/context';
import { parseRatio, resolveProps, type Resolved } from '../react/resolve';
import { AppPlayerContext, type AppController } from './context';
import { lookOf } from './look';
import { app } from './platform';
import type { VideoPlace, VideoSettings } from './provider';
import { Message, Stage } from './Stage';
import { useStorage } from './storage';

export interface PrestigePlayerProps extends Partial<MediaItem> {
  /** Id from the PrestigeProvider media library. Individual props take priority over the library. */
  mediaId?: string;
  /** Name in analytics and saved position. */
  videoId?: string;
  viewer?: Viewer;
  /** playback: load right away. page: load when someone presses play. */
  performance?: 'playback' | 'page';
  /** Fetches an access token for a private Cloudflare video. */
  getToken?: () => Promise<string>;
  /** Go along with every request for the video, such as { Authorization: 'Bearer …' }. */
  headers?: Record<string, string>;
  /** The sound goes on when someone leaves the app or locks the phone. Needs supportsBackgroundPlayback in the app config. */
  backgroundPlayback?: boolean;
  analytics?: AnalyticsAdapter[];
  onEvent?: (event: PlayerEvent) => void;
  /** Gives access to the player, for example to seek yourself. */
  onController?: (controller: AppController | null) => void;
  /** Lets the app turn the screen, for example. */
  onFullscreen?: (on: boolean) => void;
  style?: StyleProp<ViewStyle>;
}

/** The player for apps. It plays Cloudflare Stream, HLS, mp4 and audio with the phone's own video player. */
export function PrestigePlayer(props: PrestigePlayerProps): ReactElement {
  const settings = usePrestigeSettings();
  const ready = useStorage();
  const resolved = resolveProps(props, settings);
  if (typeof resolved === 'string') return <Empty aspectRatio={props.aspectRatio} text={resolved} />;
  if (!ready) return <Empty aspectRatio={resolved.props.aspectRatio} />;
  return <Player key={`${sourceKey(resolved.source)}|${resolved.props.videoId ?? resolved.props.mediaId ?? ''}`} {...resolved} />;
}

export const ratioOf = (aspectRatio: string | undefined): number => {
  const [width, height] = parseRatio(aspectRatio) ?? [16, 9];
  return width / height;
};

/** What stands in the player's place while there is nothing to play. */
export function Empty({ aspectRatio, text, button, style, onPress }: { aspectRatio?: string | undefined; text?: string; button?: string; style?: StyleProp<ViewStyle>; onPress?: () => void }): ReactElement {
  const { defaults } = usePrestigeSettings();
  const look = lookOf(mergePresets(defaults).style);
  return (
    <View style={[styles.player, look.frame, { backgroundColor: look.background, aspectRatio: ratioOf(aspectRatio) }, style]}>
      {text && <Message text={text} look={look} {...(button && { button })} {...(onPress && { onPress })} />}
    </View>
  );
}

function Player({ props, source, config }: Resolved<PrestigePlayerProps>): ReactElement {
  const settings = usePrestigeSettings();
  const labels = useLabels(props.language);
  const videoId = props.videoId ?? props.mediaId;
  const viewer = props.viewer ?? settings.viewer;
  const identity = viewer?.email ?? viewer?.id ?? viewer?.name;
  const audio = source.type === 'audio' || props.audio === true;
  const poster = props.poster ?? (props.getToken ? null : defaultPoster(source));
  const { onController, onFullscreen } = props;

  const [player, setPlayer] = useState<VideoPlayer | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const window = useWindowDimensions();
  const videoSettings: VideoSettings = { background: props.backgroundPlayback ?? false, ...(props.headers && { headers: props.headers }), ...(poster && { artwork: poster }) };
  const latest = useRef(videoSettings);
  const [place] = useState<VideoPlace>(() => ({ show: setPlayer, settings: () => latest.current }));

  const options = {
    ...(props.title && { title: props.title }),
    captions: props.captions ?? [],
    autoplay: props.autoplay ?? false,
    mutedPreview: props.mutedPreview ?? false,
    previewSeconds: props.previewSeconds ?? 0,
    previewCaptions: props.previewCaptions ?? false,
    performance: props.performance ?? ('page' as const),
    savePosition: config.behavior.savePosition,
    captionsOnByDefault: config.behavior.captionsOnByDefault,
    noSkipAhead: config.behavior.noSkipAhead,
    onEnd: config.behavior.onEnd,
    analytics: props.analytics ?? settings.analytics,
    ...(identity && { viewer: identity }),
    ...(props.getToken && { getToken: props.getToken }),
    ...(props.onEvent && { onEvent: props.onEvent }),
  };
  const [controller] = useState<AppController>(() => new BaseController({ source, ...(videoId && { videoId }), ...options }, app(source)));

  // Update first, then connect: the order of these effects matters.
  useEffect(() => {
    latest.current = videoSettings;
    controller.update(options);
  });
  useEffect(() => {
    controller.attach(place);
    return () => controller.detach();
  }, [controller, place]);
  useEffect(() => {
    onController?.(controller);
    return () => onController?.(null);
  }, [controller, onController]);

  const look = useMemo(() => lookOf(config.style), [config.style]);
  const chapters = useMemo(() => resolveChapters(props.chapters), [props.chapters]);
  const toggle = () => {
    setFullscreen(!fullscreen);
    onFullscreen?.(!fullscreen);
  };
  const stage = (
    <Stage title={props.title ?? ''} player={player} audio={audio} poster={poster} headers={props.headers} viewer={viewer} previewImage={props.previewImage}
      chapters={chapters} fullscreen={fullscreen} onFullscreen={toggle} />
  );
  // Room for the camera and the line at the bottom of the screen.
  const edges = window.width > window.height ? styles.landscape : styles.portrait;
  return (
    <AppPlayerContext.Provider value={{ controller, config, labels, look }}>
      <View testID="prestige-player" style={[styles.player, look.frame, audio ? { backgroundColor: look.panel } : { backgroundColor: look.background, aspectRatio: ratioOf(props.aspectRatio) }, props.style]}>
        {/* Android shows a video in one place at a time, so it moves to the large screen and back. */}
        {!fullscreen && stage}
      </View>
      {fullscreen && (
        <Modal animationType="fade" supportedOrientations={['portrait', 'landscape']} statusBarTranslucent navigationBarTranslucent onRequestClose={toggle}>
          <StatusBar hidden />
          <View style={[styles.screen, edges]}>{stage}</View>
        </Modal>
      )}
    </AppPlayerContext.Provider>
  );
}

const styles = StyleSheet.create({
  player: { width: '100%', overflow: 'hidden' },
  screen: { flex: 1, backgroundColor: '#000000' },
  portrait: { paddingTop: 48, paddingBottom: 34 },
  landscape: { paddingHorizontal: 48, paddingBottom: 16 },
});
