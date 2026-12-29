import type { ReactElement, ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAppPlayer } from './context';
import { Icon } from './Icon';

/** A list over the video, because a menu next to a button does not fit on a phone. */
export function Panel({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }): ReactElement {
  const { labels, look } = useAppPlayer();
  return (
    <View style={[StyleSheet.absoluteFill, styles.panel, { backgroundColor: look.panel }]} accessibilityViewIsModal onAccessibilityEscape={onClose}>
      <View style={styles.head}>
        <Text accessibilityRole="header" style={[styles.title, look.font, { color: look.icons }]}>{title}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={labels.close} onPress={onClose} style={styles.close}>
          <Icon name="close" size={22} color={look.icons} />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.list}>{children}</ScrollView>
    </View>
  );
}

export function Section({ title }: { title: string }): ReactElement {
  const { look } = useAppPlayer();
  return <Text accessibilityRole="header" style={[styles.section, look.font, { color: look.icons }]}>{title}</Text>;
}

export function Option({ label, detail, selected, onSelect }: { label: string; detail?: string; selected?: boolean; onSelect: () => void }): ReactElement {
  const { look } = useAppPlayer();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: selected ?? false }} onPress={onSelect}
      style={({ pressed }) => [styles.option, pressed && styles.pressed]}>
      <View style={styles.tick}>{selected && <Icon name="check" size={18} color={look.icons} />}</View>
      <Text style={[styles.label, look.font, { color: look.icons }]}>{label}</Text>
      {detail && <Text style={[styles.detail, look.font, { color: look.icons }]}>{detail}</Text>}
    </Pressable>
  );
}

/** A short choice next to the others, so that a small player shows them all without scrolling. */
export function Choice({ label, selected, onSelect }: { label: string; selected: boolean; onSelect: () => void }): ReactElement {
  const { look } = useAppPlayer();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onSelect}
      style={({ pressed }) => [styles.choice, { borderColor: selected ? look.icons : 'transparent' }, pressed && styles.pressed]}>
      <Text style={[styles.choiceText, look.font, { color: look.icons }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  panel: { zIndex: 3 },
  head: { flexDirection: 'row', alignItems: 'center', paddingLeft: 16 },
  title: { flex: 1, fontSize: 16, fontWeight: '600' },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  list: { paddingHorizontal: 8, paddingBottom: 12 },
  section: { paddingHorizontal: 8, paddingTop: 8, paddingBottom: 2, fontSize: 13, opacity: 0.8 },
  option: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, borderRadius: 6 },
  pressed: { opacity: 0.6 },
  tick: { width: 20 },
  choice: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 7, borderWidth: 1, borderRadius: 6 },
  choiceText: { fontSize: 15, fontVariant: ['tabular-nums'] },
  label: { flex: 1, fontSize: 15 },
  detail: { fontSize: 14, opacity: 0.8, fontVariant: ['tabular-nums'] },
});
