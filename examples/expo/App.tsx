import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { formatTime, PrestigePlayer, RemotePlayer, type PlayerEvent } from 'prestige-player/react-native';

/** Your own Prestige server, and the id of a published video in its admin. Without these you see the first example only. */
const SERVER = process.env.EXPO_PUBLIC_PRESTIGE_SERVER;
const VIDEO = process.env.EXPO_PUBLIC_PRESTIGE_VIDEO ?? 'welcome';
const SAMPLE = 'https://customer-m033z5x00ks6nunl.cloudflarestream.com/b236bde30eb07b9d01318940e5fc3eda/manifest/video.m3u8';

const EXAMPLES = SERVER ? { video: 'Video', server: 'From the admin', page: 'As a page' } : { video: 'Video' };
type Example = 'video' | 'server' | 'page';

export default function App() {
  const [example, setExample] = useState<Example>('video');
  const [heard, setHeard] = useState('Nothing yet');
  const onEvent = ({ type, time, watchedPercent }: PlayerEvent) => setHeard(`${type} at ${formatTime(time)}, ${watchedPercent}% watched`);
  const choose = (name: Example) => {
    setExample(name);
    setHeard('Nothing yet');
  };
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <StatusBar style="dark" />
      <Text style={styles.title} accessibilityRole="header">Prestige Player</Text>
      <View style={styles.tabs} accessibilityRole="tablist">
        {Object.entries(EXAMPLES).map(([name, label]) => (
          <Pressable key={name} testID={`tab-${name}`} accessibilityRole="tab" aria-selected={name === example} onPress={() => choose(name as Example)}
            style={[styles.tab, name === example && styles.chosen]}>
            <Text style={[styles.tabText, name === example && styles.chosenText]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {example === 'video' && (
        <PrestigePlayer src={SAMPLE} videoId="sample" title="Cloudflare Stream" chapters={[{ time: 0, title: 'Start' }, { time: 15, title: 'Halfway' }]}
          options={{ behavior: { onEnd: 'loop' } }} backgroundPlayback onEvent={onEvent} />
      )}
      {SERVER && example === 'server' && <RemotePlayer server={SERVER} id={VIDEO} onEvent={onEvent} />}
      {SERVER && example === 'page' && <RemotePlayer server={SERVER} id={VIDEO} show="page" onEvent={onEvent} />}
      <Text testID="heard" style={styles.heard}>{heard}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#ffffff' },
  content: { width: '100%', maxWidth: 900, alignSelf: 'center', gap: 20, padding: 16, paddingTop: Platform.OS === 'web' ? 24 : 72 },
  title: { fontSize: 30, fontWeight: '700' },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tab: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16, borderWidth: 1, borderColor: '#8a8a8a', borderRadius: 7 },
  chosen: { borderColor: '#000000', backgroundColor: '#000000' },
  tabText: { fontSize: 16, fontWeight: '600' },
  chosenText: { color: '#ffffff' },
  heard: { fontSize: 15, color: '#595959' },
});
