# Examples for React and JavaScript

One example for each video service, and for the questions that come up most. Each React example needs the styles once in your app:

```tsx
import 'prestige-player/styles.css';
```

- [Cloudflare Stream player in React](#cloudflare-stream-player-in-react)
- [YouTube player in React](#youtube-player-in-react)
- [Loom video in React](#loom-video-in-react)
- [Vimeo player in React](#vimeo-player-in-react)
- [HLS player for m3u8 links](#hls-player-for-m3u8-links)
- [HTML5 video player for mp4 files](#html5-video-player-for-mp4-files)
- [Audio player in React](#audio-player-in-react)
- [Video player with a playlist](#video-player-with-a-playlist)
- [Video player for an online course](#video-player-for-an-online-course)
- [Webinar with registration](#webinar-with-registration)
- [JavaScript video player without React](#javascript-video-player-without-react)

## Cloudflare Stream player in React

Use the m3u8 link from the Cloudflare dashboard, or only the video id.

```tsx
import { PrestigePlayer } from 'prestige-player';

<PrestigePlayer
  src="https://customer-CODE.cloudflarestream.com/VIDEO_ID/manifest/video.m3u8"
  title="Lesson 1"
/>
```

This plays the video directly from Cloudflare. For the [copy lock](cloudflare.md#copy-lock), add the video in the admin and place it by name:

```tsx
import { RemotePlayer } from 'prestige-player';

<RemotePlayer server="https://video.yourdomain.com" id="lesson-1" />
```

## YouTube player in React

Your own buttons, chapters and captions around a YouTube video.

```tsx
<PrestigePlayer
  src="https://youtu.be/VIDEO_ID"
  title="Introduction"
  chapters={[{ time: 0, title: 'Start' }, { time: '1:20', title: 'Demo' }]}
/>
```

Set `consent={false}` to load nothing from YouTube until the viewer agrees.

## Loom video in React

```tsx
<PrestigePlayer src="https://www.loom.com/share/VIDEO_ID" title="Walkthrough" />
```

Loom does not let other players change the speed or the quality.

## Vimeo player in React

```tsx
<PrestigePlayer src="https://vimeo.com/VIDEO_ID" title="Trailer" />
```

## HLS player for m3u8 links

Works in browsers without built-in HLS as well, through hls.js. That part only loads when a video needs it.

```tsx
<PrestigePlayer src="https://example.com/video.m3u8" title="Webinar" />
```

## HTML5 video player for mp4 files

```tsx
<PrestigePlayer
  src="https://example.com/video.mp4"
  poster="/poster.jpg"
  captions={[{ src: '/captions-en.vtt', label: 'English', lang: 'en' }]}
/>
```

### Pictures on the timeline

```tsx
<PrestigePlayer src="https://example.com/video.mp4" thumbnails="/thumbnails.vtt" />
```

The file names a picture for each part of the video. With `#xywh=x,y,width,height` many pictures fit in one file, which loads faster:

```
WEBVTT

00:00.000 --> 00:10.000
sheet.jpg#xywh=0,0,160,90

00:10.000 --> 00:20.000
sheet.jpg#xywh=160,0,160,90
```

ffmpeg makes such a sheet, here with one picture every 10 seconds in rows of 10: `ffmpeg -i video.mp4 -vf "fps=1/10,scale=160:90,tile=10x10" -frames:v 1 sheet.jpg`. If the file is on another domain, that server has to allow it with CORS.

### Most watched parts

```tsx
<PrestigePlayer
  src="https://example.com/video.mp4"
  popularity={[40, 38, 30, 27, 36, 39, 28, 22, 25, 33, 20]}
  options={{ behavior: { mostWatched: true } }}
/>
```

A video from the admin only needs the switch: the Worker counts which parts people watched and adds the numbers from 20 views on.

## Audio player in React

A link that ends in .mp3 gets the compact audio player. Add `audio` for other links.

```tsx
<PrestigePlayer src="https://example.com/episode.mp3" title="Episode 1" />
```

## Video player with a playlist

```tsx
import { Playlist } from 'prestige-player';

<Playlist
  items={[
    { id: 'lesson-1', src: 'https://youtu.be/VIDEO_ID', title: 'Lesson 1' },
    { id: 'lesson-2', src: 'https://vimeo.com/VIDEO_ID', title: 'Lesson 2' },
  ]}
/>
```

Videos from different services can be in one list.

## Video player for an online course

The `course` preset puts the buttons below the picture, remembers where the student stopped and adds search in the captions.

```tsx
<PrestigePlayer
  src="https://customer-CODE.cloudflarestream.com/VIDEO_ID/manifest/video.m3u8"
  preset="course"
  options={{ watermark: { enabled: true, text: '{email}' } }}
  viewer={{ email: user.email }}
/>
```

## Webinar with registration

People register, wait for the start if you set one, cannot skip ahead, and see your offer at the moment you choose.

```tsx
<PrestigePlayer
  src="https://youtu.be/VIDEO_ID"
  title="Build your first AI agent"
  preset="webinar"
  options={{
    webinar: {
      headline: 'Register for the free training',
      bottomText: 'We use your address to send information about this training.',
      startsAt: '2027-03-01T19:30:00+01:00', // leave out to start right after registering
    },
    stickyOffer: { enabled: true, at: '42:10', headline: 'Join the course', buttonText: 'See the course', link: '/course' },
  }}
  onEmail={async (email, videoId, details) => { await save(email, videoId, details?.name); }}
/>
```

With the admin you set this per video under Webinar, and registrations arrive under Viewers. The Worker can send a [confirmation, a reminder and a follow-up](cloudflare.md#webinar-emails). The [webhook](cloudflare.md#webhook) passes registrations on to your email program for everything after that.

### Giveaway and upsell

![A webinar with a giveaway on the registration form, an email with a personal button, the offer below the video and the upsell after a click](images/webinar-selling.webp)

```tsx
<PrestigePlayer
  src="https://youtu.be/VIDEO_ID"
  title="Build your first AI agent"
  preset="webinar"
  options={{
    giveaway: { enabled: true, headline: 'The checklist', buttonText: 'Download the checklist', link: '/checklist.pdf' },
    stickyOffer: { enabled: true, at: '42:10', headline: 'Join the course', buttonText: 'See the course', link: '/course' },
    upsell: { enabled: true, headline: 'Add an hour of coaching', buttonText: 'Add coaching', link: '/coaching' },
  }}
/>
```

The giveaway stands on the registration form as a reason to register, and people get it right after registering. Whoever clicks the offer sees the upsell in its place, with a button to turn it down. See [`giveaway`](options.md#giveaway) and [`upsell`](options.md#upsell) for other moments.

### Webinar in your own brand

The registration, the countdown and the end screen are black and white until you add your brand. Set it once in a preset and every webinar uses it.

![Four webinar screens in different looks](images/webinar.webp)

```tsx
<PrestigeProvider presets={{
  brandedWebinar: {
    ...builtInPresets.webinar,
    webinar: {
      enabled: true,
      logo: '/logo.svg',
      background: '#0b2a6b',
      buttonColor: '#ffcf24',
      timer: 'clock',
      timerColor: '#ffcf24',
      hostName: 'Anna de Vries',
      hostRole: 'Trainer',
      hostImage: '/anna.jpg',
    },
  },
}}>
  <PrestigePlayer src="https://youtu.be/VIDEO_ID" title="Build your first AI agent" preset="brandedWebinar" />
</PrestigeProvider>
```

`theme: 'light'` turns everything around: black on white. In the admin the look is part of a style, under Webinar screens, with a preview of the registration and the countdown. The host is set per video.

### Let people choose a time and watch along together

```tsx
<PrestigePlayer
  src="https://youtu.be/VIDEO_ID"
  title="Build your first AI agent"
  preset="webinar"
  options={{
    webinar: {
      schedule: 'choice',
      times: '10:00, 19:30',
      timeZone: 'Europe/Amsterdam',
      weekdays: [1, 2, 3, 4, 5],
      soon: true, // also offers the next quarter of an hour
      live: true, // the video follows the clock
      replay: true, // watch at your own pace afterwards
    },
  }}
  onEmail={async (email, videoId, details) => { await save(email, videoId, details?.name, details?.startsAt); }}
/>
```

`details.startsAt` is the chosen session as an ISO date, and `details.timeZone` the time zone the viewer saw it in. Viewers can change that zone below the times; turn it off with `timeZonePicker: false`. With `live`, someone who joins ten minutes late lands ten minutes into the video, and coming back after a reload continues where the session is by then. After the end people can choose another time, or watch the recording if you allow that. Both settings also work on their own: a choice of times without `live` starts a normal video at the chosen time, and `live` with one `startsAt` gives one session for everybody.

Good to know:

- It is a recording. Presenting it as really live misleads your viewers and can break consumer law. A `live` session therefore always shows `recordingNote`, and there is no viewer counter or chat to imitate a crowd.
- The session runs on the clock of the viewer's device. If that is wrong, so is the start.
- The registration and the skipping block run in the browser. They stop viewers, not someone with technical knowledge. For a video with the [copy lock](cloudflare.md#copy-lock) the server also keeps it closed until the start. That works for one start for everybody; when viewers choose their own time, a session is always going on for someone, so the server lets the video through.
- Many browsers block sound without a click. Someone who reloads during the countdown may have to press the start button once.
- On iPhone, the player's own fullscreen shows no offer. It is visible again after leaving fullscreen.

## JavaScript video player without React

Take `prestige-player.js` and `hls.js` from the [latest release](https://github.com/Jasonmohab-ali/prestige-player/releases/latest). This works on any page, also in Vue, Svelte or plain HTML.

```html
<script type="module" src="/prestige-player.js"></script>

<prestige-player src="https://youtu.be/VIDEO_ID" preset="simple"></prestige-player>
```

All settings are in [Options](options.md).
