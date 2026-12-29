# Features compared with Presto Player

Compared with the public website and documentation of Presto Player 4.5, December 2026. Presto Player is a WordPress plugin; Prestige Player is written from scratch for React, plain JavaScript and Cloudflare.

## Available

| Feature | Where |
| --- | --- |
| Cloudflare Stream, YouTube, Loom, Vimeo, HLS, mp4 and audio | `src` |
| Presets: default, course, simple, minimal, youtube, and your own | `preset`, `presets` |
| Five skins, logo with link, and free choice of corner radius, border, shadow, colors, font, start button and control bar | `skin`, `style` |
| Loading indicator: ring, dots, bars, pulse or your own image | `style.loader` |
| Admin with live preview | [`/admin`](cloudflare.md#admin) |
| Every button on or off | `controls` |
| Speed, quality, picture in picture, fullscreen, skip 10 seconds | `controls` |
| Hide buttons while watching, remaining or elapsed time | `behavior` |
| Resume where you left off | `behavior.savePosition` |
| Pause when the player is out of view | `behavior.focusMode` |
| Stick to the corner while scrolling | `behavior.stickyOnScroll` |
| Stop, return to the start or repeat at the end | `behavior.onEnd` |
| Ask for an email address at a chosen moment | `emailCapture` |
| Offer with a button at a chosen moment | `callToAction` |
| Webinar: registration, one start or a choice of times, countdown, watching along with the clock, no skipping ahead, and an offer that stays | `webinar`, `stickyOffer`, `behavior.noSkipAhead` |
| Webinar screens in your own brand: logo, colors, photo, host, layout and three timers | `webinar.theme`, `webinar.logo`, `webinar.timer` and more |
| Choosing a time zone, both on the form and during the countdown | `webinar.timeZonePicker` |
| Giveaway right after registering, at a moment or at the end | `giveaway` |
| Upsell after a click on the offer or at a moment | `upsell` |
| Confirmation, reminder and follow-up by email, with a personal link | [Webinar emails](cloudflare.md#webinar-emails) |
| Action bar, also as a YouTube subscribe button | `actionBar` |
| Watermark with text, an image or viewer details | `watermark` |
| Chapters in the timeline and menu | `chapters` |
| Captions in several languages, VTT and SRT, own background | `captions`, `style` |
| Search in captions, forgiving typos | `search` |
| Texts, links and images at a set time | `overlays` |
| Muted preview with an image or captions, also of only the first seconds | `mutedPreview`, `previewSeconds` |
| Three loading modes for fast pages | `performance` |
| Popup, timestamps in text | `Popup`, `Timestamp` |
| Playlists, in code or put together in the admin | `Playlist`, `RemotePlaylist` |
| Ask for consent before YouTube or another service loads | `consent` |
| Video data for Google and a video sitemap | `VideoSchema`, `/sitemap.xml` |
| Analytics with drop-off point | `VideoReport`, `reportTo` |
| Google Analytics 4, Tag Manager and Meta Pixel, only after permission | [Analytics](analytics.md) |
| What each viewer watched, per video | [Viewers](cloudflare.md#viewers) |
| Pass emails and watch progress on to other software | [Webhook](cloudflare.md#webhook) |
| Private video and private audio with [copy lock](cloudflare.md#copy-lock) and viewer code | [Worker](cloudflare.md) |
| Media library, email list with CSV, shareable page, automatic captions | [Worker](cloudflare.md) |

Loom and Vimeo as full sources, the webinar, the version without React and the parts below were added for this player.

| Extra | Where |
| --- | --- |
| Double tap, swipe and hold on a touch screen | `behavior.touchGestures` |
| Most watched parts above the timeline, from real views | `behavior.mostWatched`, `popularity` |
| Pictures on the timeline, from Cloudflare or your own file | `thumbnails` |
| Continuing by itself after a lost connection | always on |
| Glow in the colors of the video | `style.glow` |
| Overview of all keys with `?` | always on |
| iOS and Android apps with React Native or Expo | [Apps](apps.md) |
| Views per day, and per website, iPhone or Android | [`/admin`](cloudflare.md#admin) |

## Not available

- Connections that only exist inside WordPress: page builders, course plugins, shortcodes, dynamic fields and SEO plugins.
- Ready-made connections to individual email programs. The webhook reaches them through Make, Zapier, n8n or your own address.
- Newsletters and sales campaigns. The Worker only sends the three emails around a webinar.
- Several users with their own permissions in the admin. There is one password.
- An admin screen for popups. You place those in code.
- Bunny.net as its own source. An HLS link from Bunny works; the copy lock does not.
- A screen recorder.
- Live streaming with chat. A webinar here is a recording that starts at the time you or your viewers choose.

## Limits of the video services

| Service | Limit |
| --- | --- |
| Loom | The speed cannot be changed, so that button disappears. Loom handles quality and captions itself and briefly shows its own text at the start. |
| YouTube | Shows a title and buttons for the first seconds. `hideYoutubeUi` crops them out of view, but YouTube may object to that; read their terms first. The `youtube` preset turns it on. Quality cannot be chosen. |
| Vimeo | Hiding its own buttons only works if the video owner's plan allows it. |
| YouTube, Loom, Vimeo | No copy lock and no picture in picture. |
| Captions inside the stream | Searchable as far as they have loaded. Provide a VTT file to search the whole video. |
| iPhone | Websites cannot change the volume; muting works. |
