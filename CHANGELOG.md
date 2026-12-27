# Changelog

All notable changes per version. Versions follow [Semantic Versioning](https://semver.org); until 1.0 a minor version can change how something works.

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
