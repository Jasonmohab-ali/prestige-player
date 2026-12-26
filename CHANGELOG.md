# Changelog

All notable changes per version. Versions follow [Semantic Versioning](https://semver.org); until 1.0 a minor version can change how something works.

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
