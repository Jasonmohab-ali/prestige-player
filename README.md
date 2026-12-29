<div align="center">

# Prestige Player: open-source React video player

**One video player for Cloudflare Stream, YouTube, Loom, Vimeo, HLS and mp4, with its own admin, analytics and copy lock.<br>Works in React and in plain JavaScript.**

[![CI](https://github.com/Jasonmohab-ali/prestige-player/actions/workflows/ci.yml/badge.svg)](https://github.com/Jasonmohab-ali/prestige-player/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/Jasonmohab-ali/prestige-player?color=000000)](https://github.com/Jasonmohab-ali/prestige-player/releases)
[![MIT license](https://img.shields.io/badge/license-MIT-0f7a5a)](LICENSE)
![React 18 and newer](https://img.shields.io/badge/React-18%2B-149eca?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-f38020?logo=cloudflare&logoColor=white)

<img src="docs/images/demo.gif" width="720" alt="The player starts a video, finds the word butterfly in the captions despite a typo, opens the chapters, changes style three times and ends with the registration and countdown of a webinar">

[Quick start](#quick-start) &nbsp; [Examples](docs/examples.md) &nbsp; [Options](docs/options.md) &nbsp; [Admin](#admin-with-video-analytics) &nbsp; [Copy lock](#what-the-copy-lock-does-and-does-not-do) &nbsp; [Analytics](docs/analytics.md) &nbsp; [Put it online](docs/cloudflare.md#put-it-online) &nbsp; [Questions](#questions)

</div>

Prestige Player is a React video player component, also available as a `<prestige-player>` element for any website. It gives every video the same buttons and features, wherever the video is hosted, and it plays audio too. The optional admin runs on your own Cloudflare account: add videos, design the player, build playlists and see who watches what.

## What it does

| | |
| --- | --- |
| **Player** | Chapters, searchable captions that forgive typos, speed, quality, picture in picture, muted previews, resume where you left off, gestures on phones, most watched parts, and continuing by itself after a lost connection |
| **Marketing** | Email form, offer with a button, action bar and overlays, each at the moment you choose |
| **Webinar** | Registration with name and email, one start or a choice of times, countdown, time zones, watching along with the clock, no skipping ahead, reminders by email, a giveaway, an offer at your moment and an upsell, all in your own brand. [Example](docs/examples.md#webinar-with-registration) |
| **Styling** | Five control layouts, corner radius, colors, start button, loading indicator, logo and watermark |
| **Playlists** | A list next to the player with a countdown to the next video |
| **Copy lock** | Encrypted delivery without a video link, and a viewer code to trace leaks, for Cloudflare Stream videos and uploaded mp3 files |
| **Analytics** | Views per day, on websites, iPhone or Android, where viewers drop off, and per person which parts they saw |
| **Apps** | iOS and Android with React Native or Expo, through the phone's own video player. [Set it up](docs/apps.md) |
| **Languages** | English and Dutch, or your own texts |

### Every look is yours

<img src="docs/images/skins.webp" alt="The five control layouts modern, pill, stacked, business and basic, and a start screen with a wide white start button">

The standard look is black and white. Your colors, corners and logo go on top.

### Webinars in your own brand

<img src="docs/images/webinar.webp" alt="Four webinar screens: a black registration, a white countdown in boxes, a blue countdown with a yellow clock, and a centered registration on a photo">

Set the logo, colors, photo, host and timer once, and every webinar uses them. [See how](docs/examples.md#webinar-in-your-own-brand)

### From registration to upsell

<img src="docs/images/webinar-selling.webp" alt="Four steps of a webinar: registration with time zone and giveaway, the confirmation email, the offer below the video and the upsell after a click">

A [giveaway and an upsell](docs/examples.md#giveaway-and-upsell) come with the player. The Worker sends the [confirmation, reminder and follow-up](docs/cloudflare.md#webinar-emails).

### Works with Cloudflare Stream, YouTube, Loom, Vimeo and HLS

| Service | Paste this as `src` | Speed | Quality | Own captions | Copy lock |
| --- | --- | :---: | :---: | :---: | :---: |
| Cloudflare Stream | The m3u8 link or the video id | Yes | Yes | Yes | In the admin |
| YouTube | `https://youtu.be/VIDEO_ID` | Yes | No | Yes | No |
| Loom | `https://www.loom.com/share/VIDEO_ID` | No | No | Yes | No |
| Vimeo | `https://vimeo.com/VIDEO_ID` | Mostly | No | Yes | No |
| HLS | `https://example.com/video.m3u8` | Yes | Yes | Yes | No |
| mp4, webm | `https://example.com/video.mp4` | Yes | No | Yes | No |
| Audio | `https://example.com/lesson.mp3` | Yes | No | Yes | mp3 in the admin |

[An example for each service](docs/examples.md) &nbsp; [Limits of each service](docs/features.md#limits-of-the-video-services)

## Quick start

```bash
npm install github:Jasonmohab-ali/prestige-player
```

### Use the player in React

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

## Turn features on

`options` only changes what you mention. [All options and their defaults](docs/options.md)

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

## Use the player without React

Download the zip from the [latest release](https://github.com/Jasonmohab-ali/prestige-player/releases/latest), or run `npm run build` and take `dist/standalone/`. Put `prestige-player.js` and `hls.js` on your server.

```html
<script type="module" src="/prestige-player.js"></script>

<prestige-player src="https://www.loom.com/share/VIDEO_ID" preset="simple"></prestige-player>
<a href="#" data-prestige-seek="1:20">Go to 1:20</a>
```

More settings go in the `config` attribute as JSON, or through `import { mount } from '/prestige-player.js'`.

## iOS and Android apps

```tsx
import { PrestigePlayer, RemotePlayer } from 'prestige-player/react-native';

<PrestigePlayer src="https://example.com/video.m3u8" title="Lesson 1" />
<RemotePlayer server="https://video.yourdomain.com" id="lesson-1" />
```

Plays with AVPlayer on an iPhone and ExoPlayer on Android, with the same options, styles and events as the website. YouTube, copy-locked videos, webinars and forms open in the player page of your server, inside your app. The admin shows what was watched in the app, also after someone was offline. [Install it and see what works where](docs/apps.md)

## Google Analytics, Tag Manager and Meta Pixel

See per video how many people start, reach 10, 25, 50, 75 and 90 percent, finish, register and click your offer. The player uses the tag that is already on your page and counts what was really watched, not where someone skipped to.

```html
<prestige-player media="intro" analytics="google-analytics meta-pixel"></prestige-player>
```

```tsx
<PrestigePlayer src="..." title="Introduction" analytics={analytics} /> // const analytics = [googleAnalytics(), metaPixel()]
```

Off by default, nothing before permission, and never an email address. [Set it up](docs/analytics.md)

## Admin with video analytics

<img src="docs/images/admin-videos.webp" alt="List of videos in the admin, each with a chart of where viewers drop off and the status of the copy lock">

<table>
<tr>
<td width="50%"><img src="docs/images/admin-style.webp" alt="Style editor with a live preview and settings for color, corner radius, border and shadow"><br>Design the player with a live preview</td>
<td width="50%"><img src="docs/images/admin-playlist.webp" alt="Playlist editor with five lessons and a preview next to it"><br>Put playlists together</td>
</tr>
<tr>
<td><img src="docs/images/admin-analytics.webp" alt="Analytics with a chart of how many viewers are still watching at each moment"><br>See where viewers drop off</td>
<td><img src="docs/images/admin-viewer.webp" alt="Page of one viewer with bars that show which parts of each video they saw"><br>See which parts one person saw</td>
</tr>
</table>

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

### How the parts fit together

```mermaid
flowchart LR
    Site[Your website] --> Player[Prestige Player]
    Player -->|"YouTube, Loom, Vimeo, HLS, mp4"| Services[Video services]
    Player -->|Videos from the admin| Worker[Your Cloudflare Worker]
    Admin["Admin at /admin"] --> Worker
    Worker --> D1[("D1: videos, styles, views")]
    Worker --> Stream[Cloudflare Stream]
    Worker --> R2[("R2: audio, optional")]
    Worker --> Hook["Webhook, optional"]
```

The player works on its own. The Worker is only needed for the admin, analytics and the copy lock.

## What the copy lock does and does not do

Videos on Cloudflare Stream and audio you upload arrive in encrypted pieces. There is no video link to take from the developer tools, and the picture carries a code that tells you whose copy leaked.

```mermaid
sequenceDiagram
    participant Browser as Player in the browser
    participant Worker as Your Worker
    participant Stream as Cloudflare Stream
    Browser->>Worker: Asks to open the video
    Worker->>Browser: Agrees on a key and a viewer code
    loop Every few seconds
        Browser->>Worker: Asks for the next piece
        Worker->>Stream: Fetches it with a signed address
        Stream-->>Worker: Piece of video
        Worker-->>Browser: Encrypted piece, without an address
    end
```

It is not DRM. Screen recordings and software written to imitate the player are not stopped, and no web player can fully stop them. YouTube, Loom, Vimeo and plain mp4 or m3u8 links cannot be locked at all, because those services hand out the video themselves. A `PrestigePlayer` with its own `src` is not locked either; the lock works through the admin. [How it works](docs/cloudflare.md#copy-lock)

## Keyboard shortcuts

Space or `k` plays and pauses, holding space plays at double speed, the left and right arrows skip 5 seconds, `j` and `l` skip 10, the up and down arrows change the volume, `m` mutes, `f` opens fullscreen, `c` turns captions on, `<` and `>` change the speed, `0` to `9` jump to 0 up to 90 percent, and `?` shows this list in the player.

On a touch screen: double tap the left or right side to skip 10 seconds, swipe sideways to seek, hold for double speed, and double tap the middle for fullscreen.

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

Tested in Chromium with public sample videos and a simulated Cloudflare Stream connection. The app version is played on an Android emulator and an iPhone simulator with each change. Not tested yet: a real Stream account with signed videos, Safari on iPhone, and the app version on real phones. Reports are welcome.

## Questions

<details>
<summary>Do I need Cloudflare?</summary>

No. The player works with only a video link. You need a Cloudflare account for the admin, stored analytics and the copy lock. Cloudflare Stream is a paid service; see [their prices](https://developers.cloudflare.com/stream/pricing/).
</details>

<details>
<summary>Can nobody download my video anymore?</summary>

It becomes much harder, not impossible. There is no link to copy, but a screen recording always works. [What it does not stop](docs/cloudflare.md#what-it-does-not-stop)
</details>

<details>
<summary>Is this an alternative to Presto Player without WordPress?</summary>

It covers much of the same ground for websites that do not run on WordPress: chapters, captions, email forms, playlists and analytics, in React or plain JavaScript. It is built from scratch and is not affiliated with Presto Player. [Feature comparison](docs/features.md)
</details>

<details>
<summary>Can I lock a YouTube or Loom video?</summary>

No. Those services send the video to the viewer themselves. Upload it to Cloudflare Stream to lock it.
</details>

<details>
<summary>Does it work with Vue, Svelte or a plain website?</summary>

Yes, with the [version without React](#use-the-player-without-react). It is a `<prestige-player>` element that works on any page.
</details>

<details>
<summary>Which data does it collect?</summary>

The player itself sends nothing by default. YouTube, Loom and Vimeo do their own tracking; with `consent={false}` they only load after the viewer agrees. If you connect the admin, the Worker stores how far each session watched. Google and Meta only receive something if you [turn that on](docs/analytics.md#permission-and-privacy). Names or email addresses are only kept if you turn that on, and "Forget this viewer" removes them. [Viewers](docs/cloudflare.md#viewers)
</details>

<details>
<summary>May I use it in a paid product?</summary>

Yes. The MIT license allows that, as long as you keep the license text.
</details>

## Plans

Not promises, but the list to choose from. Want one of these? [Open a request](https://github.com/Jasonmohab-ali/prestige-player/issues/new/choose).

- [ ] Test with a real Cloudflare Stream account and signed videos
- [ ] Test Safari on iPhone and iPad
- [ ] Test the app version on real phones
- [ ] Publish on npm
- [ ] An admin screen for popups
- [ ] Several admin users with their own permissions
- [ ] More languages for the buttons
- [ ] A public demo page

What changed per version is in the [changelog](CHANGELOG.md).

## Made by

[Jason Mohab-Ali](https://jasonmohabali.nl). I build with AI and show how on my channels. More of my work is on [jasonmohabali.nl](https://jasonmohabali.nl), and free step-by-step guides in Dutch are on [AI Buildprint](https://aibuildprint.nl/gratis).

<a href="https://jasonmohabali.nl"><img src="docs/images/buttons/website.gif" height="44" alt="Website of Jason Mohab-Ali"></a>
<a href="https://www.youtube.com/@jasonmohabali"><img src="docs/images/buttons/youtube.gif" height="44" alt="YouTube"></a>
<a href="https://www.instagram.com/jasonmohabali/"><img src="docs/images/buttons/instagram.gif" height="44" alt="Instagram"></a>
<a href="https://www.linkedin.com/in/jasonmohab-ali/"><img src="docs/images/buttons/linkedin.gif" height="44" alt="LinkedIn"></a>
<a href="https://www.tiktok.com/@jason.mohabali"><img src="docs/images/buttons/tiktok.gif" height="44" alt="TikTok"></a>
<a href="https://www.threads.com/@jasonmohabali"><img src="docs/images/buttons/threads.gif" height="44" alt="Threads"></a>
<a href="https://aibuildprint.nl"><img src="docs/images/buttons/ai-buildprint.gif" height="44" alt="AI Buildprint"></a>

Is this useful to you? A star helps others find it.

<a href="https://github.com/Jasonmohab-ali/prestige-player"><img src="docs/images/buttons/star.gif" height="44" alt="Star this project on GitHub"></a>

## License

[MIT](LICENSE). The built files contain hls.js, Preact and the Instrument Sans font; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

The pictures on this page show [Big Buck Bunny](https://peach.blender.org), © Blender Foundation, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). The names and numbers in them are made up.

Prestige Player is an independent project. It contains no code from Presto Player and is not affiliated with it. [Feature comparison](docs/features.md)

<!-- jason-projects:start -->

## More projects by Jason Mohab-Ali

| [AI Buildprint](https://aibuildprint.nl) | [Prestige Player](https://github.com/Jasonmohab-ali/prestige-player) |
| :---: | :---: |
| <a href="https://aibuildprint.nl"><picture><source media="(prefers-reduced-motion: reduce)" srcset="https://raw.githubusercontent.com/Jasonmohab-ali/anti-slop-nl/a8d215836973904af6789e1c68da430fc8729b07/docs/images/screens/ai-buildprint.png"><img src="https://raw.githubusercontent.com/Jasonmohab-ali/anti-slop-nl/a8d215836973904af6789e1c68da430fc8729b07/docs/images/screens/ai-buildprint.gif" alt="Follow a quote request from input through review to the result." width="420"></picture></a> | <a href="https://github.com/Jasonmohab-ali/prestige-player"><picture><source media="(prefers-reduced-motion: reduce)" srcset="https://raw.githubusercontent.com/Jasonmohab-ali/anti-slop-nl/a8d215836973904af6789e1c68da430fc8729b07/docs/images/screens/prestige-player.png"><img src="https://raw.githubusercontent.com/Jasonmohab-ali/prestige-player/1c5632268c1dbc83f652e33fc093d13f0b641ff3/docs/images/demo.gif" alt="Search captions, pick a chapter and switch player styles." width="420"></picture></a> |

| [AI Buildprint Studio](https://studio.aibuildprint.nl) | [AI Buildprint Agent](https://agent.aibuildprint.nl) |
| :---: | :---: |
| <a href="https://studio.aibuildprint.nl"><picture><source media="(prefers-reduced-motion: reduce)" srcset="https://raw.githubusercontent.com/Jasonmohab-ali/anti-slop-nl/a8d215836973904af6789e1c68da430fc8729b07/docs/images/screens/studio.png"><img src="https://raw.githubusercontent.com/Jasonmohab-ali/anti-slop-nl/a8d215836973904af6789e1c68da430fc8729b07/docs/images/screens/studio.gif" alt="Choose a quote builder and browse the sample apps in Studio." width="420"></picture></a> | <a href="https://agent.aibuildprint.nl"><picture><source media="(prefers-reduced-motion: reduce)" srcset="https://raw.githubusercontent.com/Jasonmohab-ali/anti-slop-nl/a8d215836973904af6789e1c68da430fc8729b07/docs/images/screens/agent.png"><img src="https://raw.githubusercontent.com/Jasonmohab-ali/anti-slop-nl/a8d215836973904af6789e1c68da430fc8729b07/docs/images/screens/agent.gif" alt="Switch between an email draft, an appointment and a quote." width="420"></picture></a> |

| [AI Buildprint MCP’s](https://aibuildprint.nl/gratis/mcp) | [Jason Mohab-Ali](https://jasonmohabali.nl) |
| :---: | :---: |
| <a href="https://aibuildprint.nl/gratis/mcp"><picture><source media="(prefers-reduced-motion: reduce)" srcset="https://raw.githubusercontent.com/Jasonmohab-ali/anti-slop-nl/a8d215836973904af6789e1c68da430fc8729b07/docs/images/screens/mcp.png"><img src="https://raw.githubusercontent.com/Jasonmohab-ali/anti-slop-nl/a8d215836973904af6789e1c68da430fc8729b07/docs/images/screens/mcp.gif" alt="Browse the MCP server introduction and the Notion link." width="420"></picture></a> | <a href="https://jasonmohabali.nl"><picture><source media="(prefers-reduced-motion: reduce)" srcset="https://raw.githubusercontent.com/Jasonmohab-ali/anti-slop-nl/a8d215836973904af6789e1c68da430fc8729b07/docs/images/screens/jason.png"><img src="https://raw.githubusercontent.com/Jasonmohab-ali/anti-slop-nl/a8d215836973904af6789e1c68da430fc8729b07/docs/images/screens/jason.gif" alt="Explore the Software and Cases menus on Jason’s website." width="420"></picture></a> |

| [Servicedesk](https://jasonmohabali.dev) | [SEOs.studio](https://seos.studio) |
| :---: | :---: |
| <a href="https://jasonmohabali.dev"><picture><source media="(prefers-reduced-motion: reduce)" srcset="https://raw.githubusercontent.com/Jasonmohab-ali/anti-slop-nl/a8d215836973904af6789e1c68da430fc8729b07/docs/images/screens/servicedesk.png"><img src="https://raw.githubusercontent.com/Jasonmohab-ali/anti-slop-nl/a8d215836973904af6789e1c68da430fc8729b07/docs/images/screens/servicedesk.gif" alt="Select automation and preview the start date question." width="420"></picture></a> | <a href="https://seos.studio"><picture><source media="(prefers-reduced-motion: reduce)" srcset="https://raw.githubusercontent.com/Jasonmohab-ali/anti-slop-nl/a8d215836973904af6789e1c68da430fc8729b07/docs/images/screens/seos.png"><img src="https://raw.githubusercontent.com/Jasonmohab-ali/anti-slop-nl/a8d215836973904af6789e1c68da430fc8729b07/docs/images/screens/seos.gif" alt="See a sample homepage score and the checks behind it." width="420"></picture></a> |

| [FirstReply.nl](https://firstreply.nl) | [1Creation.app](https://1creation.app) |
| :---: | :---: |
| <a href="https://firstreply.nl"><picture><source media="(prefers-reduced-motion: reduce)" srcset="https://raw.githubusercontent.com/Jasonmohab-ali/anti-slop-nl/a8d215836973904af6789e1c68da430fc8729b07/docs/images/screens/firstreply.png"><img src="https://raw.githubusercontent.com/Jasonmohab-ali/anti-slop-nl/a8d215836973904af6789e1c68da430fc8729b07/docs/images/screens/firstreply.gif" alt="See the demo inbox with sample conversations and customer details." width="420"></picture></a> | <a href="https://1creation.app"><picture><source media="(prefers-reduced-motion: reduce)" srcset="https://raw.githubusercontent.com/Jasonmohab-ali/anti-slop-nl/a8d215836973904af6789e1c68da430fc8729b07/docs/images/screens/1creation.png"><img src="https://raw.githubusercontent.com/Jasonmohab-ali/anti-slop-nl/a8d215836973904af6789e1c68da430fc8729b07/docs/images/screens/1creation.gif" alt="Explore a sample landing page and the workspace features." width="420"></picture></a> |

[Prestige Player](https://github.com/Jasonmohab-ali/prestige-player) · [Big Buck Bunny](https://peach.blender.org/) © Blender Foundation · [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)

<!-- jason-projects:end -->
