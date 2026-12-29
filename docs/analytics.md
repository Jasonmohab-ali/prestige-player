# Google Analytics, Tag Manager and the Meta Pixel

The player can tell the tools you already use what viewers do: Google Analytics 4 through the Google tag, Google Tag Manager, and the Meta Pixel. It is off until you turn it on.

- [Turn it on](#turn-it-on)
- [What is measured](#what-is-measured)
- [Set up Google Analytics](#set-up-google-analytics)
- [Set up Tag Manager](#set-up-tag-manager)
- [Set up Meta](#set-up-meta)
- [Do not count twice](#do-not-count-twice)
- [Permission and privacy](#permission-and-privacy)
- [Shareable pages](#shareable-pages)
- [Limits](#limits)

## Turn it on

The player uses the tag that is already on your page. It never loads one itself, so your own cookie banner stays in charge.

**React**

```tsx
import { PrestigeProvider, PrestigePlayer, googleAnalytics, metaPixel } from 'prestige-player';

// Outside the component, so the player does not start over.
const analytics = [googleAnalytics(), metaPixel()];

<PrestigeProvider analytics={analytics}>
  <PrestigePlayer src="https://youtu.be/VIDEO_ID" title="How it works" />
</PrestigeProvider>
```

`analytics` also works on a single `PrestigePlayer`, `RemotePlayer` or `RemotePlaylist`. With the last two, the admin keeps receiving its own report.

**Plain HTML**

```html
<prestige-player media="intro" analytics="google-analytics meta-pixel"></prestige-player>
```

The names are `google-analytics`, `google-tag-manager` and `meta-pixel`.

**Player in an iframe.** The page around it measures. Put this on that page once:

```html
<script type="module">
  import { measureFrames, googleAnalytics } from 'https://video.yourdomain.com/prestige-player.js';
  measureFrames('https://video.yourdomain.com', [googleAnalytics()]);
</script>
```

Only messages from that address count. The iframe passes on no email addresses or links.

**App.** See [Analytics in apps](apps.md#analytics) for Firebase and Meta.

Always give a video a `title`. Without one, your reports show the `videoId`.

## What is measured

| Moment | Google Analytics and Tag Manager | Meta |
| --- | --- | --- |
| Video starts, once per viewing | `video_start` | `VideoStart` |
| 10, 25, 50, 75 and 90% really watched | `video_progress` | not sent |
| At the end, with at least 90% really watched | `video_complete` | `VideoComplete` |
| Video cannot play | `video_error` | not sent |
| Registered for a webinar, or left an email address | `generate_lead` | `Lead` |
| Click on the giveaway | `resource_download` | `ResourceDownload` |
| Click on an offer, upsell or call to action | `video_cta_click` | `OfferClick` |
| Click on the button in the bar below | `video_action_click` | not sent |

Skipping ahead does not count as watching. Someone who jumps to the last minute has not reached 90%.

`generate_lead` and `Lead` go out after `onEmail` has finished without an error, not at the click on the button. Without `onEmail` nothing is stored anywhere, but the form still counts.

Google Analytics and Tag Manager receive these values:

| Value | Example |
| --- | --- |
| `video_title` | `How it works` |
| `video_percent` | `25` |
| `video_milestone` | `Start`, `25%`, `End` |
| `video_current_time`, `video_duration` | `42`, `180` |
| `video_provider` | `Prestige Player` |
| `video_url` | Address of the page, without what follows the question mark |
| `visible` | Whether the browser tab was in view |
| `action_type`, with a lead or click | `webinar`, `email form`, `giveaway`, `offer`, `upsell`, `call to action`, `button below the video` |

On a Dutch page (`<html lang="nl">`) the last two kinds of text are in Dutch, such as `Einde` and `aanbod`. Set `language` to keep one language across your whole website.

## Options

```ts
googleAnalytics({ sendTo: 'G-XXXXXXXXXX', parameters: { content_group: 'Academy' } });
googleTagManager({ dataLayer: 'myDataLayer' });
metaPixel({ pixelId: '123456789012345' });
```

| Option | For | Explanation |
| --- | --- | --- |
| `allowed` | all | Function that is asked before every event. `false` sends nothing |
| `language` | all | `'en'` or `'nl'` for the values in your reports |
| `parameters` | Google | Added to every event |
| `sendTo` | Google Analytics | One destination, when the page has several |
| `dataLayer` | Tag Manager | Name of the data layer, if you changed it |
| `pixelId` | Meta | One pixel, when the page has several |

## Set up Google Analytics

1. Play a video on your website and look at Reports, Realtime. `video_start` should be there.
2. Under Admin, Custom definitions, add two event-scoped dimensions: `video_milestone` and `action_type`. They only count from the moment you add them. Google fills video title, video provider and video URL by itself.
3. Under Admin, Events, mark `generate_lead` as a key event if registrations are what you are after.

A report with `video_title` as rows and `video_milestone` as columns shows where each video loses people.

## Set up Tag Manager

Use this instead of `googleAnalytics()`, not next to it.

1. Create data layer variables for `video_title`, `video_percent`, `video_milestone`, `video_current_time`, `video_duration`, `video_provider`, `video_url`, `visible` and `action_type`.
2. Create a trigger of the type Custom Event, with regex matching on: `^(video_start|video_progress|video_complete|video_error|video_cta_click|video_action_click|generate_lead|resource_download)$`
3. Create a Google Analytics event tag with the event name `{{Event}}`, add the variables as parameters and connect the trigger.
4. Check it in Preview before you publish.

Does another part of your website already push `generate_lead`? Then its trigger also reacts to the player. Limit it, for example to `action_type`.

## Set up Meta

1. Look at Test events in Events Manager while you play a video. `VideoStart` should be there.
2. Use `Lead` for ads that ask for registrations. The others are custom events; you can turn them into custom conversions or audiences.

Meta does not receive how far somebody watched, and with the start and end not which video. With a lead, download or offer it does receive the title of the video. The player sends no email addresses, so there is no advanced matching from here. If your server also sends `Lead` through the Conversions API, Meta counts both; choose one.

## Do not count twice

- **Google's own video measurement.** Google Analytics can measure YouTube videos by itself. If you show YouTube in this player, turn off Video engagement under Admin, Data streams, Enhanced measurement.
- **Your own code.** Does your website already measure the player or the `<video>` tag? Keep one of the two.
- **Two routes.** `googleAnalytics()` and `googleTagManager()` together count everything twice when both end up in the same property.
- **Meta.** Meta can create events from buttons by itself, under automatic events. Turn that off if leads show up twice.

## Permission and privacy

In the EU you need permission before a tag sets cookies. Load the tag after permission, and nothing else is needed: without a tag the player sends nothing, and it catches up with the start of the video when permission comes halfway.

Is the tag on the page before permission, for example with Google's consent mode? Then pass your own check:

```ts
googleAnalytics({ allowed: () => myBanner.statistics });
metaPixel({ allowed: () => myBanner.marketing });
```

The player never passes on email addresses, names, the address behind a button or the text of an error. The title of your video does go along, so do not put anyone's name in it.

## Shareable pages

A page such as `/v/intro` on the Worker has no website around it. Fill in your Google Analytics ID, Meta Pixel ID and privacy statement in the admin under Settings, Measurement on shareable pages.

<img src="images/measure-ask.webp" width="720" alt="Shareable page of a video with the question whether usage may be measured, and three equal buttons: No, Statistics only, and Yes, everything">

- Visitors get a question with equal buttons. Nothing loads before they agree, and the video plays either way.
- The choice is kept for 180 days in their browser. The button Privacy choice at the bottom changes it.
- Google receives the address without personal parts; only `utm_` and Google's click IDs stay. Signals for ads stay off.
- Videos and playlists for members only are never measured, and neither is somebody who is signed in to the admin.
- Tag Manager is not available here on purpose. A container can hold any code, and this page shares its domain with your admin.

Whether this is enough for your situation is up to you; it is not legal advice.

## Limits

- A video that starts by itself counts as `video_start`.
- Ad blockers stop Google and Meta. The [report in the admin](cloudflare.md#admin) comes from your own domain and usually gets through, so the numbers differ.
- The tests replace Google and Meta with an empty script. They prove what the player hands over, not that your account receives it. Check that once in Realtime and Test events.
