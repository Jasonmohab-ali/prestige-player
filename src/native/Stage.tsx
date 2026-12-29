import { useEffect, useRef, useState, type ReactElement } from 'react';
import { AccessibilityInfo, ActivityIndicator, Image, Pressable, StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import { VideoView, type VideoPlayer } from 'expo-video';
import type { ResolvedChapter } from '../core/chapters';
import type { Viewer } from '../core/types';
import { fillTemplate, watermarkPlace } from '../core/watermark';
import { fill } from '../react/labels';
import { useAppPlayer, useAppPlayerState } from './context';
import { Controls, PanelFor, type PanelName } from './Controls';
import { Icon } from './Icon';
import { placeOf } from './look';

const HIDE_DELAY = 3000;
/** Within this time a second tap belongs to the first. */
const DOUBLE_TAP = 280;
const HOLD = 500;
const HINT = 700;
const SKIP = 10;
/** Share of the width at each side where a double tap skips. */
const SIDE = 0.38;

interface StageProps {
  title: string;
  player: VideoPlayer | null;
  audio: boolean;
  poster: string | null;
  headers: Record<string, string> | undefined;
  viewer: Viewer | undefined;
  previewImage: string | undefined;
  chapters: ResolvedChapter[];
  fullscreen: boolean;
  onFullscreen: () => void;
}

/** A screen reader cannot find buttons that hide themselves. */
function useScreenReader(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isScreenReaderEnabled().then((enabled) => { if (mounted) setOn(enabled); });
    const listener = AccessibilityInfo.addEventListener('screenReaderChanged', setOn);
    return () => { mounted = false; listener.remove(); };
  }, []);
  return on;
}

/** Shows the buttons for a moment, as long as the video plays. */
function useButtons(hides: boolean) {
  const [visible, setVisible] = useState(true);
  const [touches, setTouches] = useState(0);
  useEffect(() => {
    if (!hides) return;
    const timer = setTimeout(() => setVisible(false), HIDE_DELAY);
    return () => clearTimeout(timer);
  }, [hides, touches]);
  return { visible: visible || !hides, wake: () => { setVisible(true); setTouches((count) => count + 1); } };
}

/** The picture: a tap shows the buttons or pauses, a double tap at the side skips and holding plays at double speed. */
function Surface({ visible, onWake, onFast }: { visible: boolean; onWake: () => void; onFast: (on: boolean) => void }): ReactElement {
  const { controller, config, labels, look } = useAppPlayer();
  const gestures = config.behavior.touchGestures;
  const [width, setWidth] = useState(0);
  const [skipped, setSkipped] = useState<{ side: 'left' | 'right'; seconds: number } | null>(null);
  const tap = useRef<{ time: number; side: 'left' | 'right' | null; seconds: number }>({ time: 0, side: null, seconds: 0 });
  const toggleTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hintTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => { clearTimeout(toggleTimer.current); clearTimeout(hintTimer.current); }, []);

  const onPress = ({ nativeEvent: { locationX } }: GestureResponderEvent) => {
    const { started, previewing, live } = controller.getState();
    if (!started || previewing) {
      void controller.play();
      return;
    }
    const side = !gestures || live || width === 0 ? null : locationX < width * SIDE ? 'left' : locationX > width * (1 - SIDE) ? 'right' : null;
    const last = tap.current;
    const now = Date.now();
    if (side && side === last.side && now - last.time < Math.max(DOUBLE_TAP, last.seconds > 0 ? HINT : 0)) {
      clearTimeout(toggleTimer.current);
      clearTimeout(hintTimer.current);
      const seconds = last.seconds + SKIP;
      tap.current = { time: now, side, seconds };
      controller.skip(side === 'left' ? -SKIP : SKIP);
      setSkipped({ side, seconds });
      hintTimer.current = setTimeout(() => setSkipped(null), HINT);
      return;
    }
    tap.current = { time: now, side, seconds: 0 };
    clearTimeout(toggleTimer.current);
    // The first tap only brings the buttons back, otherwise nobody can look at the time without pausing.
    if (visible) toggleTimer.current = setTimeout(() => controller.toggle(), side ? DOUBLE_TAP : 0);
    onWake();
  };

  return (
    <Pressable testID="prestige-surface" style={StyleSheet.absoluteFill} accessible={false} onPress={onPress} delayLongPress={HOLD}
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      onLongPress={() => { if (gestures && controller.playFast(true)) onFast(true); }}
      onPressOut={() => { controller.playFast(false); onFast(false); }}>
      {skipped && (
        <View pointerEvents="none" style={[styles.skipped, skipped.side === 'left' ? styles.left : styles.right]}>
          <Icon name={skipped.side === 'left' ? 'backward' : 'fast'} size={32} color="#ffffff" />
          <Text style={[styles.hint, look.font]}>{fill(labels.secondsShort, { seconds: String(skipped.seconds) })}</Text>
        </View>
      )}
    </Pressable>
  );
}

function StartButton({ title, raised }: { title: string; raised: boolean }): ReactElement {
  const { controller, config: { style }, labels, look } = useAppPlayer();
  const size = 72 * (style.playSize / 100);
  const plain = style.playShape === 'plain';
  const background = style.playColor ?? look.brand;
  const color = style.playIconColor ?? (plain ? '#ffffff' : look.onBrand);
  const radius = { circle: size / 2, rounded: size * 0.25, square: 0, wide: size * 0.2, plain: 0 }[style.playShape];
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, styles.center, raised && styles.raised]}>
      <Pressable testID="prestige-start" accessibilityRole="button" accessibilityLabel={title ? fill(labels.playVideo, { title }) : labels.play} onPress={() => void controller.play()}
        style={({ pressed }) => [styles.center, { width: style.playShape === 'wide' ? size * 1.45 : size, height: size, borderRadius: radius }, !plain && { backgroundColor: background, boxShadow: '0 1px 12px rgba(0, 0, 0, 0.35)' }, pressed && styles.pressed]}>
        <Icon name="play" size={size * (plain ? 0.9 : 0.46)} color={color} />
      </Pressable>
    </View>
  );
}

function Watermark({ viewer }: { viewer: Viewer | undefined }): ReactElement | null {
  const { config: { watermark } } = useAppPlayer();
  const place = useAppPlayerState((state) => watermarkPlace(watermark, state.currentTime));
  const text = fillTemplate(watermark.text, viewer);
  const scale = watermark.size / 100;
  if (!text && !watermark.image) return null;
  return (
    <View pointerEvents="none" style={[styles.corner, placeOf(place), { opacity: watermark.opacity / 100 }]}>
      {watermark.image && <Image source={{ uri: watermark.image }} resizeMode="contain" style={{ width: 120 * scale, height: 48 * scale }} />}
      {text !== '' && <Text style={{ paddingHorizontal: 6, paddingVertical: 2, fontSize: 13 * scale, color: watermark.color, backgroundColor: watermark.background }}>{text}</Text>}
    </View>
  );
}

function Captions({ raised }: { raised: boolean }): ReactElement | null {
  const { config: { style }, look } = useAppPlayer();
  const text = useAppPlayerState((state) => state.cueText);
  if (!text) return null;
  return (
    <View pointerEvents="none" style={[styles.captions, { bottom: raised ? 88 : 14 }]}>
      <Text style={[styles.caption, look.font, style.captionStyle === 'full' && styles.fullCaption,
        { color: style.captionColor, backgroundColor: style.captionBackground, fontSize: 16 * (style.captionSize / 100) }]}>{text}</Text>
    </View>
  );
}

function Loader(): ReactElement | null {
  const { config: { style }, labels, look } = useAppPlayer();
  const size = 40 * (style.loaderSize / 100);
  if (style.loader === 'none') return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center]} accessible accessibilityLabel={labels.loading}>
      {style.loader === 'image' && style.loaderImage
        ? <Image source={{ uri: style.loaderImage }} resizeMode="contain" style={{ width: size, height: size }} />
        : <ActivityIndicator size={size} color={look.loader} />}
    </View>
  );
}

function Failed(): ReactElement | null {
  const { controller, labels, look } = useAppPlayer();
  const error = useAppPlayerState((state) => state.error);
  const reconnecting = useAppPlayerState((state) => state.reconnecting);
  if (!error) return null;
  return <Message text={reconnecting ? labels.reconnecting : (labels.errors[error] ?? error)} button={labels.retry} look={look} onPress={() => controller.retry()} />;
}

export function Message({ text, button, look, onPress }: { text: string; button?: string; look: ReturnType<typeof useAppPlayer>['look']; onPress?: () => void }): ReactElement {
  return (
    <View style={[StyleSheet.absoluteFill, styles.center, styles.message]} accessibilityLiveRegion="assertive">
      <Text style={[styles.text, look.font]}>{text}</Text>
      {button && (
        <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.retry, { backgroundColor: look.brand }, pressed && styles.pressed]}>
          <Icon name="replay" size={18} color={look.onBrand} />
          <Text style={[styles.retryText, look.font, { color: look.onBrand }]}>{button}</Text>
        </Pressable>
      )}
    </View>
  );
}

export function Stage({ title, player, audio, poster, headers, viewer, previewImage, chapters, fullscreen, onFullscreen }: StageProps): ReactElement {
  const { controller, config, labels, look } = useAppPlayer();
  const { style, behavior } = config;
  const view = useRef<VideoView>(null);
  const [panel, setPanel] = useState<PanelName | null>(null);
  const [fast, setFast] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const reader = useScreenReader();
  const playing = useAppPlayerState((state) => state.playing);
  const started = useAppPlayerState((state) => state.started);
  const previewing = useAppPlayerState((state) => state.previewing);
  const buffering = useAppPlayerState((state) => state.buffering || (state.loading && state.started));
  const failed = useAppPlayerState((state) => state.error !== null);
  const ended = useAppPlayerState((state) => state.ended);
  const hasProgress = useAppPlayerState((state) => state.currentTime > 0);
  const { visible, wake } = useButtons(behavior.autoHide && playing && !audio && !panel && !reader);

  const startPip = async () => {
    try {
      await view.current?.startPictureInPicture();
    } catch (error) {
      controller.emit('error', error instanceof Error ? error.message : labels.pip);
    }
  };
  // Going to or from the large screen moves the video, and a video that is over stays black in its new place.
  const showPoster = poster !== null && !previewing && (!started || !hasProgress || (ended && !drawn));
  const showControls = (started || audio) && !previewing && !failed;
  const controls = showControls && (audio || visible) && (
    <Controls chapters={chapters} fullscreen={fullscreen} audio={audio} onFullscreen={onFullscreen} onPanel={setPanel} onTouch={wake} />
  );
  const panelView = panel && <PanelFor name={panel} chapters={chapters} audio={audio} onPip={() => void startPip()} onClose={() => { setPanel(null); wake(); }} />;

  if (audio) {
    return (
      <View style={styles.audio}>
        <View style={styles.track}>
          {poster && <Image source={{ uri: poster, ...(headers && { headers }) }} style={styles.cover} />}
          <Text numberOfLines={2} style={[styles.audioTitle, look.font, { color: look.icons }]}>{title}</Text>
          {buffering && <ActivityIndicator color={look.loader} />}
        </View>
        {controls}
        {panelView}
        <Failed />
      </View>
    );
  }
  return (
    <View style={styles.fill}>
      {player && (
        <VideoView ref={view} testID="prestige-video" player={player} style={StyleSheet.absoluteFill} nativeControls={false} contentFit="contain"
          allowsPictureInPicture allowsVideoFrameAnalysis={false} onFirstFrameRender={() => setDrawn(true)} />
      )}
      {showPoster && <Image accessible={false} source={{ uri: poster, ...(headers && { headers }) }} resizeMode={fullscreen ? 'contain' : 'cover'} style={StyleSheet.absoluteFill} />}
      {showPoster && style.posterDim > 0 && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#000000', opacity: style.posterDim / 100 }]} />}
      {showPoster && style.showTitle && title !== '' && <Text pointerEvents="none" style={[styles.title, look.font]}>{title}</Text>}
      {previewing && previewImage && <Image accessible={false} source={{ uri: previewImage }} resizeMode="cover" style={StyleSheet.absoluteFill} />}
      <Surface visible={visible} onWake={wake} onFast={setFast} />
      {previewing && playing && !previewImage && <Text pointerEvents="none" style={[styles.sound, look.font]}>{labels.tapForSound}</Text>}
      {config.watermark.enabled && started && <Watermark viewer={viewer} />}
      {style.logo && !style.hideLogo && (
        <View pointerEvents="none" style={[styles.corner, placeOf(style.logoPosition), { opacity: style.logoOpacity / 100 }]}>
          <Image source={{ uri: style.logo }} resizeMode="contain" style={{ width: style.logoSize, height: style.logoSize * 0.4 }} />
        </View>
      )}
      <Captions raised={controls !== false} />
      {fast && <Text pointerEvents="none" style={[styles.sound, look.font]}>2x</Text>}
      {buffering && !failed && <Loader />}
      {!panel && !playing && !buffering && !failed && config.controls.largePlay && <StartButton title={title} raised={controls !== false} />}
      {controls && !panel && <View style={styles.controls}>{controls}</View>}
      {panelView}
      <Failed />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  /** Clear of the bar with buttons, also on a small video. */
  raised: { bottom: 78 },
  pressed: { opacity: 0.7 },
  corner: { position: 'absolute' },
  controls: { position: 'absolute', right: 0, bottom: 0, left: 0 },
  title: { position: 'absolute', top: 16, left: 16, right: 16, color: '#ffffff', fontSize: 18, fontWeight: '600', textShadowColor: '#000000', textShadowRadius: 6 },
  sound: { position: 'absolute', top: 12, alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 16, overflow: 'hidden', color: '#ffffff', backgroundColor: 'rgba(0, 0, 0, 0.78)', fontSize: 15 },
  skipped: { position: 'absolute', top: 0, bottom: 0, width: '38%', gap: 2, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0, 0, 0, 0.42)' },
  left: { left: 0, borderTopRightRadius: 120, borderBottomRightRadius: 120 },
  right: { right: 0, borderTopLeftRadius: 120, borderBottomLeftRadius: 120 },
  hint: { color: '#ffffff', fontSize: 16, fontWeight: '600' },
  captions: { position: 'absolute', left: 16, right: 16, alignItems: 'center' },
  caption: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4, overflow: 'hidden', textAlign: 'center' },
  fullCaption: { alignSelf: 'stretch' },
  message: { zIndex: 4, padding: 20, gap: 14, backgroundColor: 'rgba(0, 0, 0, 0.88)' },
  text: { color: '#ffffff', fontSize: 16, lineHeight: 22, textAlign: 'center' },
  retry: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 18, borderRadius: 8 },
  retryText: { fontSize: 15, fontWeight: '600' },
  audio: { minHeight: 150 },
  track: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  cover: { width: 56, height: 56, borderRadius: 6 },
  audioTitle: { flex: 1, fontSize: 16, fontWeight: '600' },
});
