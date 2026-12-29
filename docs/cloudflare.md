# The Worker

The Worker stores email addresses and watch behavior in a D1 database, delivers locked videos and audio to the player in encrypted form, shows a shareable page for each video and playlist, and contains the admin.

## Put it online

```bash
npx wrangler d1 create prestige-player        # put the id in wrangler.jsonc
npx wrangler d1 migrations apply prestige-player --remote
npx wrangler secret put ADMIN_TOKEN           # choose a long random password
npm run build && npx wrangler deploy
```

Then open `/admin` and sign in with the password from `ADMIN_TOKEN`. Under Settings, enter the websites the player will be on. `ALLOWED_ORIGINS` in `wrangler.jsonc` works too and is added to that list.

| Connection | Needed for | Without it |
| --- | --- | --- |
| `STREAM`, with Cloudflare Stream turned on in your account | Uploading, locking and captioning videos | Remove the line; no video can be locked |
| `AUDIO`, an R2 bucket | Uploading and locking mp3 files | Audio only works as an open link |
| `EMAIL`, with [Cloudflare Email Service](#webinar-emails) turned on for your domain | Confirmation, reminder and follow-up of a webinar | No emails are sent |
| `WEBHOOK_URL` | Passing on emails and watch progress | Everything stays in the admin |

For audio, run `npx wrangler r2 bucket create prestige-audio` and remove the slashes in front of `r2_buckets` in `wrangler.jsonc`. Stream, R2 and D1 are paid by use after their free allowance; check the current prices at Cloudflare.

## Admin

| Screen | Does |
| --- | --- |
| Videos | Add by link, from Cloudflare or by uploading (video up to 200 MB, mp3 up to 60 MB). Chapters, captions, overlays, webinar with emails, giveaway and upsell, email form, offer and the code to place it |
| Playlists | Put videos in order, set the countdown and get the code to place it |
| Styles | Shape, color, start button, loading indicator, control bar, buttons, logo and watermark, with a live preview |
| Security | Which videos are locked, and looking up a viewer code from a leaked recording |
| Analytics | Views per day, per video and per period, for websites, iPhone and Android apart, with the point where viewers drop off |
| Viewers | Who left an email address or was recognized, what they watched, CSV download, and forgetting someone |
| Settings | Allowed websites, default style, language of the player, sender of the emails, [Google Analytics and Meta Pixel on shareable pages](analytics.md#shareable-pages) and whether to keep what each viewer watches |

The graph of the most watched parts (Styles, Control bar) uses the newest 1,000 views of a video, needs at least 20 and is up to ten minutes behind. It holds totals only, nobody can be recognized in it.

There is one password for everyone who uses the admin. Signing in lasts twelve hours. Change `ADMIN_TOKEN` and everyone is signed out at once. `LOGIN_LIMITER` in `wrangler.jsonc` slows down password guessing.

Uploaded images and captions can be 1 MB and a pdf for a giveaway 1.9 MB. They are stored in D1 and can be opened by anyone with the link.

## Viewers

By default the admin only knows who filled in the email form or registered for a webinar, not what they watched. Turn on "Keep what each viewer watches" under Settings to see, per person, which parts of which video they saw. A person is recognized when:

1. your website confirms who is watching a members-only video (`authorize`, see below),
2. they filled in the email form on that page, or
3. your code passes `viewer={{ email }}` to the player.

The first one is certain. The other two come from the browser and can be made up, so do not base certificates or payments on them.

Under Viewers you also see how many people registered for each webinar session. The CSV download has the chosen session in the column `session` and the viewer's time zone in `time_zone`.

This is personal data. Mention it in your privacy statement and check whether you need permission. "Forget this viewer" removes the email address and the link with what they watched; the anonymous counts stay.

## Webinar emails

The Worker can send three emails per webinar: a confirmation right after registering, a reminder before the start and a follow-up afterwards. All three are off until you turn them on and write them under Webinar emails in the video's settings, where you also see a preview and can send yourself a test.

1. Set up your domain in the Cloudflare dashboard under Email Service, or with `npx wrangler email sending enable yourdomain.com`. The domain has to use Cloudflare for its DNS.
2. Remove the slashes in front of `send_email` in `wrangler.jsonc`, run the migrations and deploy.
3. Enter the sender in the admin under Settings: a name and an address on that domain.
4. Turn on the emails with the webinar and send yourself a test.

Good to know:

- **Plan.** On the free Workers plan Cloudflare only delivers to addresses you have verified yourself. To reach everybody you need the paid plan. Email Service is in beta: check the [current limits and prices](https://developers.cloudflare.com/email-service/platform/pricing/).
- **Only for the webinar.** Cloudflare allows emails about something people signed up for, not newsletters or campaigns. Send your sales series from an email program, fed by the [webhook](#webhook).
- **Texts.** `{name}`, `{title}`, `{time}`, `{link}` and `{giveaway}` are filled in. On a line of their own, the last two become a button. `{time}` is in the time zone the viewer had when registering, and names that zone.
- **Personal link.** The button opens the webinar without registering again, also on another device. Whoever gets the email forwarded can use it too.
- **Unsubscribing.** Every email has a link that stops the emails about that webinar.
- **Timing.** `triggers` in `wrangler.jsonc` checks every five minutes what is due. A reminder is skipped when someone registers so late that the confirmation says the same. Nothing is sent for a video that is not published, and nobody gets the same email twice. Temporary failures are tried again.
- **Earlier registrations.** People who registered before version 0.5.0 have no personal link and get no emails.
- **Privacy.** For these emails the Worker also keeps the time zone, the page someone registered on and which emails were sent. Mention the emails in your privacy statement. "Forget this viewer" removes all of it.

## Webhook

Set the address with `npx wrangler secret put WEBHOOK_URL`. The Worker then sends a `POST` with JSON for each event, for example to Make, Zapier or n8n, where you connect your email program.

| `type` | When | Fields |
| --- | --- | --- |
| `email` | Someone fills in the email form | `email`, `name`, `videoId`, `optIn` |
| `registration` | Someone registers for a webinar | `email`, `name`, `videoId`, `title`, `startsAt`: the session, also when the viewer chose it, `timeZone`, `optIn` |
| `start` | A view begins | `videoId`, `title`, `sessionId`, `viewer`, `percent` |
| `progress` | 25, 50 and 75 percent really watched; skipping ahead does not count | same |
| `complete` | 95 percent really watched | same, with `percent: 100` |

`optIn` is the answer to the checkbox of `optInText`: `true`, `false`, or `null` when the form had no checkbox. Only add someone to other emails when it is `true`. A yes stays a yes when the same person fills in the form again without the tick; taking it back goes through the unsubscribe link of your email program.

Every message also has `at`, the time. `viewer` is `null` unless you keep what each viewer watches. A message can arrive twice when two reports cross; use `sessionId`, `type` and `percent` together to skip doubles. A message that fails is not sent again.

Set `WEBHOOK_SECRET` as well, and each message carries `X-Prestige-Signature`: the HMAC-SHA256 of the body in hexadecimal. Compare it to be sure the message came from your Worker.

## Search engines

`/sitemap.xml` lists every published video that is not for members only. Submit it in Google Search Console for the domain of the Worker. Google only shows a video that has an image, so give audio and plain files a poster image if you want them listed. The iframe page itself stays out of the search results; the page you put it on can be shown with the video.

## Addresses

| Address | Who | Does |
| --- | --- | --- |
| `POST /api/views` | player | Store a view report |
| `POST /api/emails` | player | Store an email address |
| `GET /api/player/:id` | everyone | Published video with its style |
| `GET /api/playlist/:id` | everyone | Published playlist, with only the videos this viewer may see |
| `GET /v/:id`, `/list/:id` | everyone | Shareable page |
| `GET /embed/:id`, `/embed-list/:id` | everyone | Only the player, for an iframe |
| `GET /files/:id` | everyone | Uploaded image or captions |
| `GET /poster/:id` | everyone | Still image of a published locked video |
| `GET`, `POST /stop/:seat` | receiver of an email | Stop the emails about a webinar |
| `GET /api/seat/:seat` | receiver of an email | Registration that belongs to a personal link |
| `GET /sitemap.xml`, `/robots.txt` | everyone | For search engines |
| `POST /api/play/:id` | viewer with access | Open a locked video: ticket for ten minutes, viewer code |
| `POST /api/part` | player with a ticket | One encrypted piece |
| `GET /api/plays/:code` | admin | Who belongs to a viewer code |
| `GET /api/stats?videoId=&from=&to=&platform=` | admin | Analytics, fits `VideoReport`. `platform` is `web`, `ios` or `android` |
| `GET /api/stats/days`, same filters | admin | Views per day and platform |
| `GET`, `DELETE /api/viewers`, `GET /api/viewers?viewer=` | admin | Viewers, one viewer, forgetting a viewer |
| `GET /api/emails`, `/api/emails.csv` | admin | Email addresses |
| `GET`, `PUT`, `DELETE /api/media/:id` | admin | Media library |
| `GET`, `POST /api/mails/:id` | admin | Which emails were sent, and sending a test |
| `GET /api/playlists`, `PUT`, `DELETE /api/playlists/:id` | admin | Playlists |
| `GET /api/styles`, `PUT`, `DELETE /api/styles/:id` | admin | Styles |
| `GET`, `PUT /api/settings` | admin | Settings |
| `POST /api/files`, `POST /api/audio` | admin | Upload an image, captions, a pdf or an mp3 |
| `GET`, `POST /api/stream` | admin | List or upload videos in Cloudflare |
| `POST /api/captions/:id` | admin | Have captions created: `{ "language": "en" }` |

Admin addresses work with the sign-in from `/admin` or, from a server, with the header `Authorization: Bearer ADMIN_TOKEN`. Never put that token in the code of a website.

```bash
curl -X PUT https://video.yourdomain.com/api/media/lesson-1 -H "Authorization: Bearer $ADMIN_TOKEN" \
  -d '{"title":"Lesson 1","published":true,"protected":true,"config":{"src":"CLOUDFLARE_VIDEO_ID"}}'
```

## Copy lock

A Cloudflare video gets the copy lock as soon as you add it. Turn it on or off under Security in the video's settings. Uploaded audio is always locked.

How it works:

1. The Worker turns on "Require signed URLs" at Cloudflare. The ordinary link to the video stops working. Uploaded audio has no ordinary link at all.
2. Player and Worker agree on a key for each viewer. The browser can use that key but cannot read it out.
3. Every piece of a few seconds arrives encrypted through `POST /api/part`. The network tab shows no m3u8, no mp4 or mp3 and no Cloudflare address.
4. The picture always shows the viewer (if your website passes that on) and a six-character viewer code. If someone removes that watermark, the video stops. Audio has no picture, so there a leak cannot be traced from the recording.
5. `PART_LIMITER` in `wrangler.jsonc` lets through enough pieces to watch at double speed and skip around, and slows down anyone who tries to fetch the whole video at once.

### What it does not stop

- A screen or sound recording, or a camera in front of the screen. The watermark then shows whose copy it is.
- Software written to imitate the player, or to take the decrypted video from the browser's memory. Only DRM (Widevine and FairPlay) makes that harder, and Cloudflare Stream does not offer it. Because this project is open source, assume that people can read how the player works. The lock does not depend on that being secret: the keys stay on your server.
- YouTube, Loom, Vimeo and plain mp4 or m3u8 links. Those services hand out the video themselves.

The lock costs extra requests to the Worker: about 30 per minute watched for video, about 6 for audio. Old browsers without Media Source Extensions and iPhones with iOS 17.0 or older cannot play locked videos.

The `plays` table stores the code, the video, the time and what you pass as `viewer` for each time someone watches. If that is an email address, mention it in your privacy statement. Forgetting the viewer removes it here too.

### Members only

Also turn on Members only for the video, and tell `server/entry.ts` who may watch. Until you do, nobody gets access.

```ts
export default createWorker({
  authorize: async (request) => {
    const answer = await fetch('https://yourdomain.com/api/me', { headers: { Cookie: request.headers.get('Cookie') ?? '' } });
    if (!answer.ok) return false;
    const { email } = await answer.json();
    return { viewer: email };
  },
});
```

`viewer` appears in the watermark and with the viewer code. `return true` works too; then only the code is in the picture.

On your website use `RemotePlayer`, `<prestige-player media="…">` or the iframe. They handle the lock. Your website has to be listed under Settings, also for the iframe.

`getToken` and `signStreamToken` still exist for those who work without this Worker. A token only stops people from passing on links. Anyone who may watch can also download the video with that token.
