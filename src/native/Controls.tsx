import { useState, type ReactElement } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ResolvedChapter } from '../core/chapters';
import { chapterAt } from '../core/chapters';
import type { IconName } from '../core/icon-shapes';
import { formatTime, shownTime, speedsFor } from '../core/time';
import { useAppPlayer, useAppPlayerState } from './context';
import { Icon } from './Icon';
import { Choice, Option, Panel, Section } from './Panel';
import { Progress } from './Progress';

/** Below this width the buttons to skip make room; a double tap does the same. */
const NARROW = 480;

export type PanelName = 'chapters' | 'captions' | 'settings';

function Button({ icon, label, onPress, active }: { icon: IconName; label: string; onPress: () => void; active?: boolean }): ReactElement {
  const { look } = useAppPlayer();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: active ?? false }} onPress={onPress}
      style={({ pressed }) => [styles.button, { width: look.button, height: look.button }, pressed && styles.pressed]}>
      <Icon name={icon} size={look.button * 0.52} color={look.icons} />
      {active && <View style={[styles.dot, { backgroundColor: look.icons }]} />}
    </Pressable>
  );
}

function Time(): ReactElement {
  const { config, look } = useAppPlayer();
  const duration = useAppPlayerState((state) => Math.floor(state.duration));
  const time = useAppPlayerState((state) => Math.floor(state.currentTime));
  return <Text style={[styles.time, look.font, { color: look.icons }]}>{shownTime(time, duration, config.behavior.timeDisplay)}</Text>;
}

interface ControlsProps {
  chapters: ResolvedChapter[];
  fullscreen: boolean;
  audio: boolean;
  onFullscreen: () => void;
  onPanel: (panel: PanelName) => void;
  /** Keeps the buttons in view while they are in use. */
  onTouch: () => void;
}

export function Controls({ chapters, fullscreen, audio, onFullscreen, onPanel, onTouch }: ControlsProps): ReactElement {
  const { controller, config, labels, look } = useAppPlayer();
  const { controls: show } = config;
  const playing = useAppPlayerState((state) => state.playing);
  const ended = useAppPlayerState((state) => state.ended);
  const muted = useAppPlayerState((state) => state.muted || state.volume === 0);
  const hasCaptions = useAppPlayerState((state) => state.captions.length > 0);
  const caption = useAppPlayerState((state) => state.caption);
  const hasSettings = useAppPlayerState(({ capabilities }) => (show.speed && capabilities.rate) || (show.quality && capabilities.quality) || (show.pip && !audio && capabilities.pip));
  const [width, setWidth] = useState(0);
  const wide = width >= NARROW;
  return (
    <View style={[styles.bar, { backgroundColor: look.bar }]} onTouchStart={onTouch} onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
      {show.progress && <Progress chapters={chapters} onTouch={onTouch} />}
      <View style={styles.buttons}>
        {show.rewind && wide && <Button icon="rewind" label={labels.rewind} onPress={() => controller.skip(-10)} />}
        {show.play && (
          <Button icon={playing ? 'pause' : ended ? 'replay' : 'play'} label={playing ? labels.pause : ended ? labels.replay : labels.play} onPress={() => controller.toggle()} />
        )}
        {show.forward && wide && <Button icon="forward" label={labels.forward} onPress={() => controller.skip(10)} />}
        {show.time && <Time />}
        <View style={styles.space} />
        {show.volume && <Button icon={muted ? 'muted' : 'volume'} label={muted ? labels.unmute : labels.mute} onPress={() => controller.setMuted(!muted)} />}
        {show.chapters && chapters.length > 0 && <Button icon="chapters" label={labels.chapters} onPress={() => onPanel('chapters')} />}
        {show.captions && hasCaptions && <Button icon="captions" label={labels.captions} active={caption !== null} onPress={() => onPanel('captions')} />}
        {hasSettings && <Button icon="quality" label={labels.settings} onPress={() => onPanel('settings')} />}
        {show.fullscreen && !audio && (
          <Button icon={fullscreen ? 'exitFullscreen' : 'fullscreen'} label={fullscreen ? labels.exitFullscreen : labels.fullscreen} onPress={onFullscreen} />
        )}
      </View>
    </View>
  );
}

function Chapters({ chapters, onClose }: { chapters: ResolvedChapter[]; onClose: () => void }): ReactElement {
  const { controller, labels } = useAppPlayer();
  const current = useAppPlayerState((state) => chapterAt(chapters, state.currentTime)?.time);
  return (
    <Panel title={labels.chapters} onClose={onClose}>
      {chapters.map((chapter) => (
        <Option key={`${chapter.time}-${chapter.title}`} label={chapter.title} detail={formatTime(chapter.time)} selected={chapter.time === current}
          onSelect={() => { controller.jump(chapter.time, chapter.title); onClose(); }} />
      ))}
    </Panel>
  );
}

function Captions({ onClose }: { onClose: () => void }): ReactElement {
  const { controller, labels } = useAppPlayer();
  const captions = useAppPlayerState((state) => state.captions);
  const selected = useAppPlayerState((state) => state.caption);
  const choose = (id: string | null) => { controller.setCaption(id); onClose(); };
  return (
    <Panel title={labels.captions} onClose={onClose}>
      <Option label={labels.off} selected={selected === null} onSelect={() => choose(null)} />
      {captions.map(({ id, label }) => <Option key={id} label={label} selected={id === selected} onSelect={() => choose(id)} />)}
    </Panel>
  );
}

function Settings({ audio, onPip, onClose }: { audio: boolean; onPip: () => void; onClose: () => void }): ReactElement {
  const { controller, config, labels } = useAppPlayer();
  const { controls: show, behavior } = config;
  const rate = useAppPlayerState((state) => state.rate);
  const quality = useAppPlayerState((state) => state.quality);
  const qualities = useAppPlayerState((state) => state.qualities);
  const can = useAppPlayerState((state) => state.capabilities);
  return (
    <Panel title={labels.settings} onClose={onClose}>
      {show.pip && !audio && can.pip && <Option label={labels.pip} onSelect={() => { onClose(); onPip(); }} />}
      {show.speed && can.rate && (
        <>
          <Section title={labels.speed} />
          <View style={styles.speeds}>
            {speedsFor(behavior.noSkipAhead).map((value) => (
              <Choice key={value} label={value === 1 ? labels.normal : `${value}x`} selected={value === rate} onSelect={() => { controller.setRate(value); onClose(); }} />
            ))}
          </View>
        </>
      )}
      {show.quality && can.quality && (
        <>
          <Section title={labels.quality} />
          {[{ id: -1, label: labels.auto }, ...qualities].map(({ id, label }) => (
            <Option key={id} label={label} selected={id === quality} onSelect={() => { controller.setQuality(id); onClose(); }} />
          ))}
        </>
      )}
    </Panel>
  );
}

export function PanelFor({ name, chapters, audio, onPip, onClose }: { name: PanelName; chapters: ResolvedChapter[]; audio: boolean; onPip: () => void; onClose: () => void }): ReactElement {
  if (name === 'chapters') return <Chapters chapters={chapters} onClose={onClose} />;
  if (name === 'captions') return <Captions onClose={onClose} />;
  return <Settings audio={audio} onPip={onPip} onClose={onClose} />;
}

const styles = StyleSheet.create({
  bar: { paddingHorizontal: 12, paddingBottom: 2 },
  buttons: { flexDirection: 'row', alignItems: 'center', marginHorizontal: -6 },
  button: { alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  dot: { position: 'absolute', bottom: 6, width: 14, height: 2, borderRadius: 1 },
  speeds: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 1 },
  time: { paddingHorizontal: 6, fontSize: 13, fontVariant: ['tabular-nums'] },
  space: { flex: 1 },
});
