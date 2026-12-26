# Prestige Player

An open-source video player for React and plain JavaScript, with its own admin and a copy lock.

One player with the same buttons and features for Cloudflare Stream, YouTube, Loom, Vimeo, HLS, mp4 and audio. The optional admin runs on your own Cloudflare account: add videos, design the player, build playlists and see who watches what.

- **Player**: chapters, searchable captions, speed, quality, playlists, popups, overlays, email form, offers, muted previews, resume where you left off
- **Styling**: five control layouts, corner radius, colors, start button, loading indicator, logo and watermark, all with a live preview
- **Copy lock**: encrypted delivery without a video link, and a viewer code to trace leaks, for Cloudflare Stream videos and uploaded mp3 files
- **Analytics**: where viewers drop off, and per person which parts they saw
- **Languages**: English and Dutch, or your own texts

## What the copy lock does and does not do

Videos on Cloudflare Stream and audio you upload arrive in encrypted pieces. There is no video link to take from the developer tools, and the picture carries a code that tells you whose copy leaked.

It is not DRM. Screen recordings and software written to imitate the player are not stopped, and no web player can fully stop them. YouTube, Loom, Vimeo and plain mp4 or m3u8 links cannot be locked at all, because those services hand out the video themselves. A `PrestigePlayer` with its own `src` is not locked either; the lock works through the admin. [How it works](docs/cloudflare.md#copy-lock)

## Install

```bash
npm install github:Jasonmohab-ali/prestige-player
```

## Use in React

```tsx
import { PrestigePlayer } from 'prestige-player';
import 'prestige-player/styles.css';

<PrestigePlayer
  src="https://customer-CODE.cloudflarestream.com/VIDEO_ID/manifest/video.m3u8"
  title="Lesson 1"
  chapters={[{ time: 0, title: 'Start' }, { time: '1:20', title: 'Exercise' }]}
  preset="course"
/>
```

`src` can be an ordinary YouTube, Loom or Vimeo link. The player recognizes the service.

### Turn features on

`options` only changes what you mention. Every option is explained in [src/core/types.ts](src/core/types.ts).

```tsx
<PrestigePlayer
  src="https://youtu.be/VIDEO_ID"
  options={{
    skin: 'pill',
    style: { brandColor: '#1f5fbf', logo: '/logo.svg' },
    behavior: { savePosition: true, stickyOnScroll: true },
    emailCapture: { enabled: true, at: 20, headline: 'Want to keep watching?' },
    callToAction: { enabled: true, at: 100, headline: 'Join us?', link: '/offer' },
    watermark: { enabled: true, text: '{email}' },
  }}
  viewer={{ email: user.email }}
  onEmail={async (email, videoId) => { await save(email, videoId); }}
/>
```

### Settings for the whole website

```tsx
<PrestigeProvider
  media={{ intro: { src: '...', title: 'Introduction' } }}
  defaults={{ style: { brandColor: '#1f5fbf', logo: '/logo.svg' } }}
  analytics={[googleAnalytics(), reportTo('https://video.yourdomain.com/api/views')]}
>
  <PrestigePlayer mediaId="intro" />
</PrestigeProvider>
```

Pass values that live outside the component, so the players do not redraw needlessly.

### Other parts

| Part | Does |
| --- | --- |
| `<Playlist items={[...]} />` | List of videos with a countdown to the next one |
| `<Popup buttonText="Watch" src="..." />` | Video in a window over the page |
| `<Timestamp time="1:20" />` | Text link that jumps to a moment in the video |
| `<VideoSchema ... />` | Video data for Google |
| `<VideoReport stats={...} />` | Chart of where viewers drop off |
| `<RemotePlayer />`, `<RemotePlaylist />` | A video or playlist from the admin |
| `findPlayer('intro')` | Control a player from your own code: `play()`, `pause()`, `seek(30)` |

### Language

Buttons are in English. Use `language="nl"` for Dutch, or give `PrestigeProvider` your own `labels`; copy `english` from this package as a start.

## Use without React

`npm run build` creates `dist/standalone/`. Put `prestige-player.js` and `hls.js` on your server.

```html
<script type="module" src="/prestige-player.js"></script>

<prestige-player src="https://www.loom.com/share/VIDEO_ID" preset="simple"></prestige-player>
<a href="#" data-prestige-seek="1:20">Go to 1:20</a>
```

More settings go in the `config` attribute as JSON, or through `import { mount } from '/prestige-player.js'`.

## Admin

The admin is a Cloudflare Worker with a D1 database. [Put it online](docs/cloudflare.md#put-it-online), then open `/admin`. You place a video or playlist by its name; change its style later and it changes everywhere.

```tsx
<RemotePlayer server="https://video.yourdomain.com" id="lesson-1" />
<RemotePlaylist server="https://video.yourdomain.com" id="course" />
```

```html
<script type="module" src="https://video.yourdomain.com/prestige-player.js"></script>
<prestige-player media="lesson-1"></prestige-player>
<prestige-player playlist="course"></prestige-player>
```

Does a website not allow scripts? Use the iframe code from the admin.

## Keyboard shortcuts

Space or `k` plays and pauses, the left and right arrows skip 5 seconds, `j` and `l` skip 10, the up and down arrows change the volume, `m` mutes, `f` opens fullscreen, `c` turns captions on, `<` and `>` change the speed.

## Develop

```bash
npm install
npm run dev            # demo at http://localhost:5188
npm run dev:admin      # admin at http://localhost:5189, next to `npx wrangler dev`
npm test               # fast tests
npm run test:browser   # plays real videos, needs internet
npm run test:worker    # runs the Worker locally and walks through storage and admin
```

The last two use Playwright. Install it once with `npm install --no-save playwright && npx playwright install chromium`. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Status

Tested in Chromium with public sample videos and a simulated Cloudflare Stream connection. Not tested yet: a real Stream account with signed videos, and Safari on iPhone. Reports are welcome.

## License

[MIT](LICENSE). The built files contain hls.js, Preact and the Instrument Sans font; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Prestige Player is an independent project. It contains no code from Presto Player and is not affiliated with it. [Feature comparison](docs/features.md)
