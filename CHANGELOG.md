# Changelog

All notable changes per version. Versions follow [Semantic Versioning](https://semver.org); until 1.0 a minor version can change how something works.

## 0.7.0 (27 December 2026)

- New: `broadcast` plays a real live stream. The player waits with a countdown, shows the picture once the broadcast is on air, loads it again after a drop and closes with an end screen. It asks a status address, the `lifecycle` address of a Cloudflare Stream live input, or your own `getBroadcast`. [Example](docs/examples.md#real-live-broadcast-with-questions)
- New: a question form below a broadcast (`broadcast.questions`, `onQuestion`). The Worker stores questions for videos from the admin; read them at `/api/questions` and `/api/questions.csv`
- New: `reactions` shows reactions from an earlier session below a recording, each at its own moment, under a line that says where they come from
- New event `question`, without the text of the question
- A live stream counts watch time in the view report, and sends no `milestone` or `watched`, because it has no length
- "Forget this viewer" also removes that viewer's questions
- Features: live streaming is no longer under "Not available". A chat between viewers and a viewer counter still are

Database migration: `0008_questions.sql`. Run it before you put the Worker online.

## 0.6.0 (27 December 2026)

- Measure in Google Analytics 4, Google Tag Manager and the Meta Pixel: start, 10, 25, 50, 75 and 90 percent really watched, finished, registrations, giveaway downloads and clicks on an offer. Off by default. [Setting it up](docs/analytics.md)
- New: `googleTagManager()`, `metaPixel()`, and the attribute `analytics="google-analytics google-tag-manager meta-pixel"` on `<prestige-player>`
- New: `measureFrames()` measures a player in an iframe with the tags of the page around it
- Admin: Google Analytics and Meta Pixel on shareable pages, with a question that comes first and nothing loaded before the answer. The code for your own website is with each video under Embed
- Events have the `title` of the video, there is a new event `watched`, and `error` says with `fatal` whether the video itself stopped
- Changed: `googleAnalytics()` follows what was really watched. `video_progress` comes at five fixed steps instead of every 10 percent, and `video_complete` needs 90 percent watched instead of reaching the end. Expect lower, more honest numbers than before
- Changed: in Google Analytics `video_title` is the title instead of the `videoId`, and a click on the giveaway is `resource_download` instead of `file_download`, which Google already sends by itself
- Changed: `analytics` on `RemotePlayer` and in `PrestigeProvider` comes on top of the report to the admin instead of replacing it. If you added `reportTo` with the address of the admin yourself, remove it there
- `RemotePlaylist` accepts `analytics`

No database migration this time.

## 0.5.0 (27 December 2026)

- Webinar: viewers see which time zone the times are in and can choose another, on the form and during the countdown (`timeZonePicker`, on by default). The form now also shows the date of a webinar with one start
- Webinar: a confirmation, a reminder and a follow-up by email, sent by the Worker through Cloudflare Email Service. Off by default; you write them per webinar, with a preview and a test. Every email has a personal button that skips registering again and a link to stop the emails. [Setting it up](docs/cloudflare.md#webinar-emails)
- `giveaway`: something free right after registering, at a moment or at the end, also named on the registration form
- `upsell`: a second offer after a click on the first one, or at a moment
- Admin: all of this per video, the sender under Settings, and uploading a pdf for the giveaway
- `onEmail` receives `details.timeZone`, the webhook sends it with a registration, and the CSV download has a new last column `time_zone`
- New events `giveaway-show`, `giveaway-click`, `upsell-show`, `upsell-click` and `upsell-decline`
- Fixed: leaving fullscreen right after entering it could be ignored
- Changed: the label `ownTimeZone` is gone, `timeZone` and `freeWith` are new. This only matters if you wrote your own texts

When updating the Worker, run `npx wrangler d1 migrations apply prestige-player --remote` before you deploy.

## 0.4.0 (27 December 2026)

- New standard look: black and white, for the player, the webinar and the admin. Players with a `brandColor` of their own keep it; those without one had a crimson start button and now get a white one. Set `style: { brandColor: '#b3203f' }` to keep the old color
- Webinar in your own brand: logo, colors, a photo behind the screens, the host with name and picture, two layouts and a black or white base (`theme`, `layout`, `logo`, `background`, `color`, `backgroundImage`, `hostName`, `hostRole`, `hostImage`)
- Webinar: three timers, in any color (`timer`, `timerColor`). The days disappear once less than a day is left
- Webinar: the player grows when the registration needs more room, for example on a phone, instead of scrolling inside the video
- Admin: Webinar screens as part of a style, with a preview of the registration and the countdown
- Text on a button with only a `buttonColor` is now black or white, whichever reads best
- Fixed: the volume slider had the beige of the browser instead of the color of the other buttons
- `builtInPresets` can be extended for a preset of your own, see [the example](docs/examples.md#webinar-in-your-own-brand)

## 0.3.0 (27 December 2026)

- Webinar: people can choose a session when they register, from daily times you set and optionally the next quarter of an hour, and change it later (`schedule`, `times`, `timeZone`, `weekdays`, `daysAhead`, `soon`)
- Webinar: a session in which everybody watches along with the clock (`live`). Joining late means joining further on, without pausing or seeking. A note that it is a recording stays in view (`recordingNote`), and people can watch at their own pace afterwards if you allow that (`replay`)
- Admin: all of this per video, and registrations per session under Viewers. The CSV download has a new last column `session`, and the webhook sends the chosen start
- `onEmail` receives `details.startsAt`
- Fixed: pointing at a locked webinar before it started could show an error instead of the countdown

When updating the Worker, run `npx wrangler d1 migrations apply prestige-player --remote` before you deploy.

## 0.2.0 (27 December 2026)

- Webinar: registration with name and email, a start time with countdown and calendar button, no skipping ahead, and an offer that appears at a chosen moment and stays. Preset `webinar`, also in the admin
- `behavior.noSkipAhead` for courses, without the rest of the webinar
- Names next to email addresses in the admin, the CSV download and the webhook, and a new webhook message `registration`
- Fixed: a player that was placed under the pointer, for example after clicking a thumbnail, kept loading forever

When updating the Worker, run `npx wrangler d1 migrations apply prestige-player --remote` before you deploy. The CSV download has a new column `name` after `email`.

## 0.1.0 (26 December 2026)

First public version.

- Player for React and for plain HTML: Cloudflare Stream, YouTube, Loom, Vimeo, HLS, mp4 and audio
- Chapters, captions with search, playlists, popups, overlays, email form, offers, action bar and muted previews
- Five control layouts with free choice of colors, corners, start button, loading indicator, logo and watermark
- Admin on a Cloudflare Worker with D1: videos, playlists, styles, security, analytics, viewers and settings
- Copy lock for Cloudflare Stream videos and uploaded mp3 files, with a viewer code to trace leaks
- Webhook for emails and watch progress, and a video sitemap
- Buttons and messages in English and Dutch

Not tested yet: a real Cloudflare Stream account with signed videos, and Safari on iPhone.
