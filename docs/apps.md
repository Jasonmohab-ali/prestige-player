# The player in iOS and Android apps

`prestige-player/react-native` is the player for apps made with React Native or Expo. It uses the video player of the phone itself: AVPlayer on an iPhone or iPad and ExoPlayer on Android. The options, styles, texts and events are the ones you know from the website.

- [Install](#install)
- [Play a video](#play-a-video)
- [Play a video from the admin](#play-a-video-from-the-admin)
- [What works where](#what-works-where)
- [Analytics](#analytics)
- [Members and signed videos](#members-and-signed-videos)
- [Fullscreen](#fullscreen)
- [Background sound and picture in picture](#background-sound-and-picture-in-picture)
- [Your own buttons](#your-own-buttons)
- [Capacitor and Ionic](#capacitor-and-ionic)
- [Limits](#limits)

## Install

You need Expo SDK 58 or newer, or React Native with [Expo modules](https://docs.expo.dev/bare/installing-expo-modules/).

```bash
npm install github:Jasonmohab-ali/prestige-player
npx expo install expo-video react-native-svg react-native-webview @react-native-async-storage/async-storage
```

These parts contain native code, so build the app again: `npx expo run:ios` or `npx expo run:android`. [`examples/expo`](../examples/expo) is a complete app to start from.

## Play a video

```tsx
import { PrestigePlayer } from 'prestige-player/react-native';

<PrestigePlayer
  src="https://customer-CODE.cloudflarestream.com/VIDEO_ID/manifest/video.m3u8"
  title="Lesson 1"
  videoId="lesson-1"
  chapters={[{ time: 0, title: 'Start' }, { time: '1:20', title: 'Exercise' }]}
  options={{ style: { brandColor: '#ffd400' }, behavior: { savePosition: true } }}
/>
```

There is no stylesheet to import. `PrestigeProvider` works as it does [on a website](../README.md#settings-for-the-whole-website).

## Play a video from the admin

```tsx
import { RemotePlayer } from 'prestige-player/react-native';

<RemotePlayer server="https://video.yourdomain.com" id="lesson-1" />
```

Change the title, style or chapters in the admin and every app follows, without a new version in the store.

Some things only exist on a web page: YouTube, Vimeo, Loom, the copy lock, webinars, forms, offers and overlays. `RemotePlayer` then shows the player page of your server inside the app by itself. `show="page"` always does that. For a playlist, use `<PlayerPage server="…" id="course" playlist />`.

## What works where

| | Phone's own player | Page of the server |
| --- | --- | --- |
| Cloudflare Stream, HLS, mp4 and mp3 | Yes | Yes |
| YouTube, Vimeo, Loom | No | Yes |
| Copy lock | No | Yes |
| Chapters, captions, speed, quality, resume | Yes | Yes |
| Gestures, watermark, logo, poster, muted preview | Yes | Yes |
| Searching captions, pictures on the timeline, most watched parts, glow | No | Yes |
| Email form, offer, action bar, overlays, webinar, giveaway, upsell | No | Yes |
| Background sound, lock screen buttons | Yes | No |
| Analytics in the admin | Yes | Yes |

In the phone's own player the loading indicator is your own image or the spinner of the phone; the other shapes of `style.loader` are for the web.

## Analytics

`RemotePlayer` reports to the admin which parts were watched. Under Analytics you see the views per day and choose between websites, iPhone and iPad, and Android. Without internet the report waits on the phone and goes along later. The page of the server reports every five seconds, so when someone closes the screen at most the last seconds are missing.

For a video with only a link, add the report yourself:

```tsx
import { emptyOutbox, PrestigePlayer, reportFromApp } from 'prestige-player/react-native';

const REPORTS = 'https://video.yourdomain.com/api/views';
const analytics = [reportFromApp(REPORTS)];

useEffect(() => emptyOutbox(REPORTS), []);   // sends what stayed behind
<PrestigePlayer src="…" videoId="lesson-1" title="Lesson 1" analytics={analytics} />
```

**Firebase and Meta.** Give the player the function of the package your app already uses. The names of the events are the same as [on a website](analytics.md#what-is-measured).

```tsx
import { getAnalytics, logEvent } from '@react-native-firebase/analytics';
import { AppEventsLogger } from 'react-native-fbsdk-next';
import { firebaseAnalytics, metaAppEvents } from 'prestige-player/react-native';

const analytics = [
  firebaseAnalytics((name, parameters) => logEvent(getAnalytics(), name, parameters), { allowed: () => permission.statistics }),
  metaAppEvents((name, parameters) => AppEventsLogger.logEvent(name, parameters), { allowed: () => permission.marketing }),
];
```

Ask for permission before you measure, and on an iPhone also through App Tracking Transparency when Meta follows people across apps. The player never passes on email addresses, links or the text of an error.

## Members and signed videos

`headers` go along with every request to your server, so its `authorize` can recognize a member:

```tsx
<RemotePlayer server="https://video.yourdomain.com" id="lesson-1" headers={{ Authorization: `Bearer ${token}` }} viewer={{ email: user.email }} />
```

They never go to another address, such as the servers of Cloudflare Stream. For a private Cloudflare video without the Worker, use `getToken`.

## Fullscreen

The phone's own player fills the screen by itself. It turns along with the phone if your app allows that (`"orientation": "default"` in the app config). To turn it yourself, use `onFullscreen`, for example with `expo-screen-orientation`.

A page inside an iPhone app cannot fill the screen by itself. `onFullscreen` tells you when it wants to; make the player larger there.

## Background sound and picture in picture

Add this to the app config and build again:

```json
{ "expo": { "plugins": [["expo-video", { "supportsBackgroundPlayback": true, "supportsPictureInPicture": true }]] } }
```

Picture in picture is then under Settings in the player. `backgroundPlayback` on `PrestigePlayer` or `RemotePlayer` keeps the sound going when someone locks the phone, with buttons on the lock screen.

## Your own buttons

```tsx
const [player, setPlayer] = useState<AppController | null>(null);

<PrestigePlayer src="…" onController={setPlayer} />
<Button title="To the exercise" onPress={() => player?.seek(80)} />
```

[Everything the controller can do](options.md#controlling-the-player-from-code)

## Capacitor and Ionic

An app made with Capacitor or Ionic is a website inside an app, so you use the player for the web. The admin still knows whether it was an iPhone or Android. Add the addresses of the app under Settings, Websites allowed to use the player: `capacitor://localhost` for iOS and `https://localhost` for Android.

## Limits

- The copy lock runs in the page. It does not stop screen recording on a phone; there it is as strong as [on a website](cloudflare.md#what-it-does-not-stop).
- Use `prestige-player` for the web version of an Expo app. The parts for the phone open in a browser, but Chrome cannot play HLS with them.
- Downloading for offline use, casting to a television and ads are not included.
- Every change is played on an Android emulator and an iPhone simulator. Real phones are not tested yet.
