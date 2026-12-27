# Options

Everything you can set on a player. The types with short explanations are in [src/core/types.ts](../src/core/types.ts); your editor shows them while you type.

- [The video](#the-video)
- [The component](#the-component)
- [Presets](#presets)
- [Options](#options-1)
- [Controlling the player from code](#controlling-the-player-from-code)
- [Events](#events)

## The video

Props of `PrestigePlayer`, items of `Playlist` and entries of `media` in `PrestigeProvider`.

| Prop | Type | Explanation |
| --- | --- | --- |
| `src` | link or `VideoSource` | YouTube, Loom, Vimeo, Cloudflare Stream, m3u8, mp4 or mp3. A bare Cloudflare video id works too |
| `title`, `description` | text | Shown in lists and used for Google |
| `poster` | link | Image before the video starts. YouTube, Cloudflare, Vimeo and Loom fill it in by themselves |
| `chapters` | `{ time, title }[]` | `time` is seconds or text such as `'1:20'` |
| `captions` | `{ src, label, lang }[]` | VTT or SRT |
| `overlays` | `TimedOverlay[]` | Text, link or image with `from`, `to` and `position` |
| `aspectRatio` | text | For example `'16:9'`, `'9:16'` or `'1:1'` |
| `preset` | name or options | See [Presets](#presets) |
| `options` | options | Changes parts of the preset for this video only |
| `autoplay` | yes or no | Browsers only allow this without sound |
| `mutedPreview` | yes or no | Plays without sound until the viewer clicks |
| `previewSeconds` | number | Repeats only the first seconds as a preview |
| `previewImage`, `previewCaptions` | link, yes or no | Shown over the preview |
| `audio` | yes or no | Compact audio player, for links that do not end in .mp3 or similar |
| `language` | `'en'` or `'nl'` | Language of the buttons |

## The component

| Prop | Explanation |
| --- | --- |
| `mediaId` | Takes the video from `media` in `PrestigeProvider` |
| `videoId` | Name in analytics, saved position and `findPlayer` |
| `performance` | `playback` loads right away, `page` on interaction, `extreme` does not load the poster in advance either |
| `viewer` | `{ id, email, name }`, for the watermark and analytics |
| `consent` | `false` loads nothing from the video service until the viewer agrees; `onConsent` tells you when |
| `analytics` | List of adapters: `reportTo(url)`, `googleAnalytics()`, `googleTagManager()`, `metaPixel()` or your own. See [Analytics](analytics.md) |
| `onEvent`, `onEmail`, `onController` | See [Events](#events) and [Controlling the player](#controlling-the-player-from-code) |
| `getToken` | Fetches an access token for a private Cloudflare video without the Worker |

## Presets

| Name | For |
| --- | --- |
| `default` | All buttons |
| `course` | Control bar below the picture, remembers the position, search in captions |
| `simple` | Without skip, speed, quality, picture in picture and chapters |
| `minimal` | Only the large start button |
| `webinar` | Registration first, no skipping ahead, remembers the position. See [Webinar](examples.md#webinar-with-registration) |
| `youtube` | Crops the YouTube title bar out of view. Read YouTube's terms first |

Add your own with `presets` in `PrestigeProvider`. Settings stack in this order, and the last one wins: `defaults`, preset, `options`.

## Options

### General

| Option | Default | Choices |
| --- | --- | --- |
| `skin` | `modern` | `modern`, `business`, `stacked`, `basic`, `pill` |
| `controls` | all `true` | `largePlay`, `play`, `rewind`, `forward`, `progress`, `time`, `volume`, `speed`, `quality`, `chapters`, `captions`, `pip`, `fullscreen` |

### `behavior`

| Option | Default | Explanation |
| --- | --- | --- |
| `autoHide` | `true` | Hides the buttons while watching |
| `timeDisplay` | `remaining` | Or `elapsed` |
| `savePosition` | `false` | Continues where the viewer stopped, on the same device |
| `captionsOnByDefault` | `false` | |
| `focusMode` | `false` | Only plays while the tab and the player are visible |
| `stickyOnScroll` | `false` | Moves to the corner when the viewer scrolls past |
| `onEnd` | `stop` | Or `restart` (back to the start) or `loop` |
| `noSkipAhead` | `false` | Viewers can go back, but not past the point they have watched. Also limits the speed to normal |
| `hideYoutubeUi` | `false` | Experimental: crops the YouTube title bar and logo |

### `style`

| Option | Default | Explanation |
| --- | --- | --- |
| `brandColor`, `onBrandColor` | white, black | The second is for text on the brand color; empty picks black or white |
| `background` | | Behind the video |
| `font` | `page` | `page`, `system`, `rounded`, `serif`, `mono` |
| `radius` | `8` | Corners of the player in pixels |
| `borderWidth`, `borderColor` | `0`, `#ffffff` | |
| `shadow` | `none` | `none`, `soft`, `strong` |
| `playShape` | `circle` | `circle`, `rounded`, `square`, `wide`, `plain` |
| `playSize` | `100` | Percent of the normal size |
| `playColor`, `playIconColor` | | Empty follows the brand color |
| `playPulse` | `false` | |
| `posterDim` | `0` | Darkens the poster, in percent |
| `showTitle` | `false` | Title over the poster |
| `controlsBackground`, `controlsColor` | | |
| `controlsOpacity` | `85` | Percent |
| `controlsRadius` | `6` | Pixels |
| `controlSize` | `100` | Percent |
| `progressColor`, `progressHeight` | none, `5` | Height in pixels |
| `loader` | `ring` | `ring`, `dots`, `bars`, `pulse`, `image`, `none` |
| `loaderColor`, `loaderSize`, `loaderImage` | none, `100`, none | `loaderImage` goes with `loader: 'image'` |
| `logo`, `logoLink` | | |
| `hideLogo` | `false` | |
| `logoPosition` | `top-right` | Also `top-left`, `bottom-left`, `bottom-right`, `center` |
| `logoSize`, `logoOpacity` | `130`, `100` | Largest width in pixels, percent |
| `captionStyle` | `default` | Or `full`, a bar across the whole width |
| `captionBackground`, `captionColor`, `captionSize` | `#000000`, `#ffffff`, `100` | |

### `emailCapture`

| Option | Default | Explanation |
| --- | --- | --- |
| `enabled` | `false` | |
| `at` | `0` | Moment in percent of the video |
| `allowSkip` | `false` | |
| `headline` | Enter your email address to watch | |
| `bottomText` | | |
| `buttonText` | Play | |
| `buttonColor`, `buttonTextColor`, `radius` | none, none, `6` | |

### `callToAction`

| Option | Default | Explanation |
| --- | --- | --- |
| `enabled` | `false` | |
| `at` | `100` | Moment in percent of the video |
| `headline`, `bottomText` | Want to know more? | |
| `link`, `openInNewTab` | none, `false` | |
| `showButton`, `buttonText` | `true`, See the offer | |
| `showRewatch` | `true` | Button to watch again |
| `buttonColor`, `buttonTextColor`, `buttonRadius` | none, none, `6` | |
| `backgroundOpacity` | `75` | Percent |

### `actionBar`

| Option | Default | Explanation |
| --- | --- | --- |
| `enabled` | `false` | |
| `at` | `0` | Moment in percent of the video |
| `text`, `background` | | |
| `button` | `none` | `none`, `custom`, `youtube` |
| `buttonText`, `buttonLink` | Read more | For `custom` |
| `youtubeChannel` | | Channel id or `@name`, for `youtube` |
| `buttonColor`, `buttonTextColor`, `buttonRadius` | none, none, `6` | |

### `webinar`

| Option | Default | Explanation |
| --- | --- | --- |
| `enabled` | `false` | Asks for a registration before the video, once per browser. Skipped when `viewer` already has an email address |
| `headline`, `text` | Register to watch | |
| `askName` | `true` | Asks for a name as well |
| `buttonText`, `bottomText` | Register | |
| `schedule` | `date` | `date`: one start for everybody. `choice`: viewers pick a session when they register |
| `startsAt` | | For `date`. Date and time with time zone, such as `2027-03-01T19:30:00+01:00`. Until then viewers see a countdown and can put it in their calendar |
| `times`, `timeZone` | `10:00, 19:30`, `UTC` | For `choice`. Start times on the clock of this time zone, such as `Europe/Amsterdam`. Viewers see them in their own |
| `timeZonePicker` | `true` | Viewers see the time zone their times are in and can choose another. The choice is remembered in their browser |
| `weekdays`, `daysAhead` | every day, `7` | For `choice`. Days as numbers, 1 is Monday and 7 is Sunday, and how many days ahead people can choose |
| `soon` | `false` | For `choice`. Also offers the next quarter of an hour |
| `live` | `false` | Everybody watches along with the clock. Joining late means joining further on, without pausing, seeking or changing the speed |
| `recordingNote` | Recorded training | Stays in view during a `live` session. The wording is yours; when empty, the default text shows |
| `replay` | `false` | Lets people watch at their own pace once their `live` session is over |
| `theme` | `dark` | Look of the registration, the countdown and the end screen: `dark` is white on black, `light` is black on white |
| `layout` | `split` | `split`: your story next to the form or the timer. `center`: everything below each other, as on a phone |
| `logo` | logo of the player | |
| `background`, `color` | those of the theme | With only a background, the text becomes black or white by itself |
| `backgroundImage` | | Photo behind the screens, toned down so the text stays readable |
| `hostName`, `hostRole`, `hostImage` | | Who gives the webinar |
| `timer`, `timerColor` | `plain`, none | `plain`: large figures. `boxes`: every figure in its own box. `clock`: one line with colons |
| `buttonColor`, `buttonTextColor`, `radius` | none, none, `6` | Without a color the button gets the brand color, or that of the text when the brand color would disappear into the background |

### `broadcast`

A real live broadcast. This is something else than `webinar.live`, which plays a recording along with the clock. [Example](examples.md#real-live-broadcast-with-questions)

| Option | Default | Explanation |
| --- | --- | --- |
| `enabled` | `false` | The player waits for the broadcast, plays it without seeking or pausing, picks it up again after a drop and closes when it is over. Turns the registration of `webinar` off |
| `statusUrl` | | Address the player asks whether the broadcast is on air. It answers `{ "state": "waiting" \| "live" \| "over", "src": "…m3u8", "startsAt": "…" }`. The `lifecycle` address of a Cloudflare Stream live input is understood as it is. Without it and without `getBroadcast`, `src` is the stream and `startsAt` decides when it starts |
| `startsAt`, `endsAt` | | Planned start and end as dates with time zone. The start gives the countdown. After the end, a broadcast that is off air counts as over; before it, as paused |
| `pollSeconds` | `10` | Seconds between two checks, at least 3 |
| `headline`, `waitingText` | The broadcast starts soon | Waiting screen |
| `pausedText` | The picture has stopped… | When the picture stopped after it was on air |
| `overHeadline`, `overText` | The broadcast is over | End screen |
| `replayLink`, `replayText` | none, Watch the recording | Button on the end screen |
| `questions` | `false` | Form below the video to send a question to the host. It is not a chat: other viewers do not see it |
| `questionsUrl` | | Address that receives each question as JSON, when you do not use `onQuestion` or a video from the admin |
| `questionsHeadline`, `questionsText`, `questionsButton`, `questionsThanks` | Ask a question | |
| `askName` | `true` | Asks for a name with the question |

The screens take their look from `webinar` (`theme`, `layout`, `logo`, `background`, host, `timer`).

### `reactions`

Reactions that were really given during an earlier session, shown below the recording at the moment they were given.

| Option | Default | Explanation |
| --- | --- | --- |
| `enabled` | `false` | |
| `items` | `[]` | `{ at, text, name? }` each. `at` is the moment in the recording, in seconds or as `"12:30"`. Without items nothing is shown |
| `note` | Reactions from the live session | Stays above the reactions and says where they come from. When empty, the default text shows |
| `visible` | `4` | How many stay in view |

### `stickyOffer`

Appears below the video while it plays on, or in the corner in fullscreen. It stays, also when the viewer goes back. `callToAction` is the offer that pauses the video.

| Option | Default | Explanation |
| --- | --- | --- |
| `enabled` | `false` | |
| `at` | `0` | Seconds or text such as `'42:10'` |
| `headline`, `text` | The offer | |
| `link`, `openInNewTab` | none, `true` | Without a link there is no button |
| `buttonText` | See the offer | |
| `background`, `color`, `buttonColor`, `buttonTextColor`, `buttonRadius` | none, none, none, none, `6` | |

### `giveaway`

Something free for the people who watch, such as a checklist or template. Appears below the video, or in the corner in fullscreen.

| Option | Default | Explanation |
| --- | --- | --- |
| `enabled` | `false` | |
| `when` | `registration` | `registration`: right after registering, also during the countdown. `moment`: from `at` on. `end`: after the video |
| `at` | `0` | For `moment`. Seconds or text such as `'20:00'` |
| `announce` | `true` | Names the giveaway on the registration form |
| `headline`, `text`, `image` | Your free gift | |
| `link`, `openInNewTab`, `buttonText` | none, `true`, Download it | Without a link there is no button. Anyone who has the link can open it |
| `background`, `color`, `buttonColor`, `buttonTextColor`, `buttonRadius` | none, none, none, none, `6` | |

### `upsell`

A second offer that takes the place of `stickyOffer`.

| Option | Default | Explanation |
| --- | --- | --- |
| `enabled` | `false` | |
| `when` | `click` | `click`: after a click on the first offer. `moment`: from `at` on |
| `at` | `0` | For `moment` |
| `headline`, `text`, `image` | Goes well with it | |
| `link`, `openInNewTab`, `buttonText` | none, `true`, Add this too | |
| `declineText` | No thanks | Closes the upsell and brings back the first offer. Empty: no such button |
| `background`, `color`, `buttonColor`, `buttonTextColor`, `buttonRadius` | none, none, none, none, `6` | |

A click is not a purchase: the player cannot see what someone buys on your checkout page.

### `watermark`

| Option | Default | Explanation |
| --- | --- | --- |
| `enabled` | `false` | |
| `text` | `{email}` | May contain `{email}`, `{name}`, `{id}`, `{date}` and `{domain}` |
| `image` | | |
| `position` | `alternate` | Moves to another corner, or stays in one position |
| `interval` | `10` | Seconds per corner |
| `size`, `opacity` | `100`, `60` | Percent |
| `color`, `background` | `#ffffff`, `#000000` | |

This watermark is for show. Videos with the copy lock get their own, which cannot be turned off.

### `search`

| Option | Default | Explanation |
| --- | --- | --- |
| `enabled` | `false` | Search in captions |
| `placeholder` | Search captions | |
| `minLength` | `2` | Letters before it starts to search |
| `threshold` | `0.3` | `0` is literal, `1` matches everything |

## Controlling the player from code

```ts
import { findPlayer } from 'prestige-player';

const player = findPlayer('intro'); // the videoId or mediaId; empty takes the newest player on the page
player?.play();
player?.pause();
player?.seek(30);
player?.jump('1:20');
```

In React, `onController` gives you the same object.

## Events

`onEvent` receives `type`, `videoId`, `title`, `time`, `duration`, `percent`, `watchedPercent` and sometimes `detail`. With `error`, `fatal` says whether the video itself stopped.

| Type | When |
| --- | --- |
| `ready`, `play`, `pause`, `seek`, `ended`, `error` | Playback |
| `milestone` | Every 10 percent of the video, also after skipping |
| `watched` | 10, 25, 50, 75 and 90 percent really watched; `detail` is the number |
| `complete` | The video and every screen after it are finished. Skipping to the end counts too; check `watchedPercent` for what was really watched |
| `email`, `email-skip` | Email form |
| `register` | Registration for a webinar; `detail` is the address |
| `question` | A viewer sent a question while the broadcast was on air. The question itself is never in an event |
| `offer-show`, `offer-click` | Offer that stays |
| `giveaway-show`, `giveaway-click` | Giveaway |
| `upsell-show`, `upsell-click`, `upsell-decline` | Upsell |
| `cta-show`, `cta-click`, `action-click`, `overlay-click` | Offer, action bar and overlays |
| `chapter` | The viewer picks a chapter; `detail` is its title |

```tsx
<PrestigePlayer
  src="https://youtu.be/VIDEO_ID"
  onEvent={(event) => { if (event.type === 'complete' && event.watchedPercent > 90) markLessonDone(event.videoId); }}
/>
```
