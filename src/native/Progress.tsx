import { useState, type ReactElement } from 'react';
import { StyleSheet, Text, View, type AccessibilityActionEvent, type GestureResponderEvent } from 'react-native';
import { chapterAt, type ResolvedChapter } from '../core/chapters';
import { formatTime, percentOf } from '../core/time';
import { useAppPlayer, useAppPlayerState } from './context';

const STEP = 5;
const THUMB = 14;

/** The timeline. Dragging shows the moment first and only jumps once the finger lets go. */
export function Progress({ chapters, onTouch }: { chapters: ResolvedChapter[]; onTouch: () => void }): ReactElement {
  const { controller, config, labels, look } = useAppPlayer();
  const duration = useAppPlayerState((state) => state.duration);
  const time = useAppPlayerState((state) => state.currentTime);
  const buffered = useAppPlayerState((state) => state.buffered);
  const [width, setWidth] = useState(0);
  const [dragged, setDragged] = useState<number | null>(null);
  const shown = dragged ?? time;
  const percent = percentOf(shown, duration);
  const height = config.style.progressHeight;

  const at = (event: GestureResponderEvent) => (width > 0 ? Math.min(1, Math.max(0, event.nativeEvent.locationX / width)) * duration : 0);
  const drag = (event: GestureResponderEvent) => {
    onTouch();
    setDragged(at(event));
  };
  const onAction = ({ nativeEvent }: AccessibilityActionEvent) => controller.skip(nativeEvent.actionName === 'increment' ? STEP : -STEP);
  const hint = dragged === null ? null : [formatTime(shown), chapterAt(chapters, shown)?.title].filter(Boolean).join('  ');

  return (
    <View style={styles.area} testID="prestige-progress" accessible accessibilityRole="adjustable" accessibilityLabel={labels.seek}
      accessibilityValue={{ text: `${formatTime(time)} / ${formatTime(duration)}` }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={onAction}
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      onStartShouldSetResponder={() => duration > 0} onResponderTerminationRequest={() => false}
      onResponderGrant={drag} onResponderMove={drag} onResponderTerminate={() => setDragged(null)}
      onResponderRelease={(event) => { setDragged(null); controller.seek(at(event)); }}>
      <View pointerEvents="none" style={[styles.track, { height, borderRadius: height / 2 }]}>
        <View style={[styles.rest, { backgroundColor: look.icons }]} />
        <View style={[styles.part, { width: `${percentOf(buffered, duration)}%`, backgroundColor: look.icons, opacity: 0.35 }]} />
        <View style={[styles.part, { width: `${percent}%`, backgroundColor: look.progress }]} />
        {duration > 0 && chapters.filter((chapter) => chapter.time > 0 && chapter.time < duration).map((chapter) => (
          <View key={`${chapter.time}-${chapter.title}`} style={[styles.mark, { left: `${percentOf(chapter.time, duration)}%` }]} />
        ))}
      </View>
      <View pointerEvents="none" style={[styles.thumb, { left: `${percent}%`, backgroundColor: look.progress }]} />
      {hint && <Text pointerEvents="none" numberOfLines={1} style={[styles.hint, look.font, { backgroundColor: look.panel, color: look.icons }]}>{hint}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  area: { height: 32, justifyContent: 'center' },
  track: { overflow: 'hidden' },
  rest: { ...StyleSheet.absoluteFill, opacity: 0.28 },
  part: { position: 'absolute', top: 0, bottom: 0, left: 0 },
  mark: { position: 'absolute', top: 0, bottom: 0, width: 2, backgroundColor: '#000000' },
  thumb: { position: 'absolute', width: THUMB, height: THUMB, marginLeft: -THUMB / 2, borderRadius: THUMB / 2 },
  hint: { position: 'absolute', bottom: 34, alignSelf: 'center', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6, overflow: 'hidden', fontSize: 14, fontVariant: ['tabular-nums'] },
});
