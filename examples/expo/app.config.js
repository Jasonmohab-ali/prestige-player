// Both plain http and the address below are only for a server on your own computer. Your real server has https.
const isLocal = process.env.EXPO_PUBLIC_PRESTIGE_SERVER?.startsWith('http://');

module.exports = {
  name: 'Prestige Player',
  slug: 'prestige-player-example',
  scheme: 'prestigeplayer',
  version: '1.0.0',
  orientation: 'default',
  userInterfaceStyle: 'light',
  ios: { supportsTablet: true, bundleIdentifier: 'dev.prestigeplayer.example' },
  android: { package: 'dev.prestigeplayer.example' },
  plugins: [
    // Sound that goes on in the background, and a small window outside the app.
    ['expo-video', { supportsBackgroundPlayback: true, supportsPictureInPicture: true }],
    ['expo-build-properties', { android: { usesCleartextTraffic: Boolean(isLocal) } }],
  ],
};
