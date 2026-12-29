import { useState } from 'react';
import { builtInPresets, defaultTexts, formatTime, isTimeZone, mergePresets, parseSource, parseTime, parseTimes, resolvePreset, storedAudioId, type CaptionTrack, type Chapter, type Language, type MediaItem, type OverlayPosition, type PlayerController, type PresetConfig, type PresetInput, type TimedOverlay } from '../src';
import { api, messageOf, playable, useLoad, type Media, type SavedStyle, type Settings } from './api';
import { go, useUnsavedGuard } from './route';
import { setting, SettingsFields, type Setting } from './SettingsFields';
import { EmbedCode } from './EmbedCode';
import { MailFields } from './MailFields';
import { jumpTo, Stage } from './Stage';
import { Timeline } from './Timeline';
import { Choice, EditorBar, Groups, ImageField, Notice, Pending, Range, Status, Text, Toggle, Upload } from './ui';

const load = async (signal: AbortSignal) => {
  const [media, styles, settings] = await Promise.all([api.media(signal), api.styles(signal), api.settings(signal)]);
  return { media, styles, settings };
};
const moment = { kind: 'range', min: 0, max: 100, unit: '%' } as const;
const color = { kind: 'color', optional: true } as const;
const link = { kind: 'text', type: 'url', placeholder: 'https://…' } as const;
const rounding = { kind: 'range', min: 0, max: 40, unit: 'px' } as const;

const emailSettings: Setting[] = [
  setting('emailCapture', 'enabled', 'Ask for an email address', { kind: 'toggle' }, { help: 'Addresses arrive under Viewers.' }),
  ...[
    setting('emailCapture', 'at', 'Moment in the video', moment),
    setting('emailCapture', 'headline', 'Heading', { kind: 'text' }),
    setting('emailCapture', 'bottomText', 'Text below', { kind: 'text', multiline: true }),
    setting('emailCapture', 'optInText', 'Checkbox', { kind: 'text', multiline: true }, { help: 'A separate yes, for example for other emails. Starts unchecked. Empty: no checkbox.' }),
    setting('emailCapture', 'buttonText', 'Button text', { kind: 'text' }),
    setting('emailCapture', 'buttonColor', 'Button color', color),
    setting('emailCapture', 'radius', 'Corner radius', rounding),
    setting('emailCapture', 'allowSkip', 'Viewer may skip', { kind: 'toggle' }),
  ].map((item): Setting => ({ ...item, when: ({ emailCapture }) => emailCapture.enabled })),
];
const offerSettings: Setting[] = [
  setting('callToAction', 'enabled', 'Show offer', { kind: 'toggle' }),
  ...[
    setting('callToAction', 'at', 'Moment in the video', moment),
    setting('callToAction', 'headline', 'Heading', { kind: 'text' }),
    setting('callToAction', 'bottomText', 'Text below', { kind: 'text', multiline: true }),
    setting('callToAction', 'buttonText', 'Button text', { kind: 'text' }),
    setting('callToAction', 'link', 'Link', link, { help: 'Without a link there is no button.' }),
    setting('callToAction', 'openInNewTab', 'Open in a new tab', { kind: 'toggle' }),
    setting('callToAction', 'buttonColor', 'Button color', color),
    setting('callToAction', 'buttonRadius', 'Button corner radius', rounding),
    setting('callToAction', 'backgroundOpacity', 'Dark overlay', { ...moment, step: 5 }),
    setting('callToAction', 'showRewatch', 'Button to watch again', { kind: 'toggle' }),
  ].map((item): Setting => ({ ...item, when: ({ callToAction }) => callToAction.enabled })),
];
const barSettings: Setting[] = [
  setting('actionBar', 'enabled', 'Show bar below the video', { kind: 'toggle' }),
  ...[
    setting('actionBar', 'at', 'Appears from', moment),
    setting('actionBar', 'text', 'Text', { kind: 'text' }),
    setting('actionBar', 'background', 'Bar color', color),
    setting('actionBar', 'button', 'Button', { kind: 'choice', options: { none: 'None', custom: 'Own link', youtube: 'Subscribe on YouTube' } }),
  ].map((item): Setting => ({ ...item, when: ({ actionBar }) => actionBar.enabled })),
  setting('actionBar', 'buttonText', 'Button text', { kind: 'text' }, { when: ({ actionBar }) => actionBar.enabled && actionBar.button !== 'none' }),
  setting('actionBar', 'buttonLink', 'Link', link, { when: ({ actionBar }) => actionBar.enabled && actionBar.button === 'custom' }),
  setting('actionBar', 'youtubeChannel', 'YouTube channel', { kind: 'text', placeholder: '@channelname' }, { when: ({ actionBar }) => actionBar.enabled && actionBar.button === 'youtube' }),
  setting('actionBar', 'buttonRadius', 'Button corner radius', rounding, { when: ({ actionBar }) => actionBar.enabled && actionBar.button !== 'none' }),
];
const webinarSettings: Setting[] = [
  setting('webinar', 'enabled', 'Ask people to register first', { kind: 'toggle' }, { help: 'Names and addresses arrive under Viewers. Turning this on also turns on the settings that belong to a webinar.' }),
  ...[
    setting('webinar', 'headline', 'Heading', { kind: 'text' }),
    setting('webinar', 'text', 'What people will learn', { kind: 'text', multiline: true }),
    setting('webinar', 'askName', 'Also ask for a name', { kind: 'toggle' }),
    setting('webinar', 'buttonText', 'Button text', { kind: 'text' }),
    setting('webinar', 'bottomText', 'Text below', { kind: 'text', multiline: true }, { help: 'For example what you use the address for.' }),
    setting('webinar', 'optInText', 'Checkbox', { kind: 'text', multiline: true }, { help: 'A separate yes, for example for emails about your course. Starts unchecked. Empty: no checkbox.' }),
    setting('webinar', 'hostName', 'Host', { kind: 'text' }),
    setting('webinar', 'hostRole', 'About the host', { kind: 'text', placeholder: 'Founder of…' }),
    setting('webinar', 'hostImage', 'Photo of the host', { kind: 'image' }, { help: 'Logo, colors and timer belong to the style, under Webinar screens.' }),
  ].map((item): Setting => ({ ...item, when: ({ webinar }) => webinar.enabled })),
  setting('webinar', 'schedule', 'Start', { kind: 'choice', options: { date: 'One moment for everybody', choice: 'Viewers choose a time' } }, { when: ({ webinar }) => webinar.enabled }),
  setting('webinar', 'startsAt', 'Starts on', { kind: 'date' }, { when: ({ webinar }) => webinar.enabled && webinar.schedule === 'date', help: 'In your own time zone. Viewers see a countdown until then. Empty: right after registering.' }),
  ...[
    setting('webinar', 'times', 'Start times', { kind: 'text', placeholder: '10:00, 19:30' }, { help: 'Separate them with commas. Viewers see them in their own time zone.' }),
    setting('webinar', 'timeZone', 'Time zone of these times', { kind: 'text', placeholder: 'Europe/Amsterdam' }),
    setting('webinar', 'weekdays', 'On these days', { kind: 'weekdays' }),
    setting('webinar', 'daysAhead', 'Can be chosen ahead', { kind: 'range', min: 1, max: 30, unit: ' days' }),
    setting('webinar', 'soon', 'Also offer the next quarter of an hour', { kind: 'toggle' }, { help: 'For people who want to watch right now.' }),
  ].map((item): Setting => ({ ...item, when: ({ webinar }) => webinar.enabled && webinar.schedule === 'choice' })),
  setting('webinar', 'timeZonePicker', 'Viewers can choose their time zone', { kind: 'toggle' }, { when: ({ webinar }) => webinar.enabled, help: 'Times are in the time zone of their device until they choose another one.' }),
  setting('webinar', 'live', 'Watch along together', { kind: 'toggle' }, { when: ({ webinar }) => webinar.enabled, help: 'The video follows the clock. Joining late means joining further on, and viewers cannot pause or skip. The preview plays as a normal video; open the page of the video to see it as your viewers do.' }),
  ...[
    setting('webinar', 'recordingNote', 'Note that this is a recording', { kind: 'text' }, { help: 'Always in view during the session, because viewers must not think it is really live. The wording is up to you.' }),
    setting('webinar', 'replay', 'Watch at your own pace afterwards', { kind: 'toggle' }),
  ].map((item): Setting => ({ ...item, when: ({ webinar }) => webinar.enabled && webinar.live })),
  setting('behavior', 'noSkipAhead', 'No skipping ahead', { kind: 'toggle' }, { help: 'Viewers can go back, but not past the point they have watched. The preview does let you skip.' }),
];
const stickySettings: Setting[] = [
  setting('stickyOffer', 'enabled', 'Offer that stays', { kind: 'toggle' }, { help: 'Appears below the video while it plays on.' }),
  ...[
    setting('stickyOffer', 'at', 'Appears at', { kind: 'text', placeholder: '42:10' }, { help: 'Minutes and seconds in the video.' }),
    setting('stickyOffer', 'headline', 'Heading', { kind: 'text' }),
    setting('stickyOffer', 'text', 'Text', { kind: 'text', multiline: true }),
    setting('stickyOffer', 'buttonText', 'Button text', { kind: 'text' }),
    setting('stickyOffer', 'link', 'Link', link, { help: 'Without a link there is no button.' }),
    setting('stickyOffer', 'background', 'Background', color),
    setting('stickyOffer', 'color', 'Text color', color),
    setting('stickyOffer', 'buttonColor', 'Button color', color),
    setting('stickyOffer', 'buttonRadius', 'Button corner radius', rounding),
  ].map((item): Setting => ({ ...item, when: ({ stickyOffer }) => stickyOffer.enabled })),
];

/** Look of a card below the video. */
const cardLook = (group: 'giveaway' | 'upsell'): Setting[] => [
  setting(group, 'image', 'Image', { kind: 'image' }),
  setting(group, 'background', 'Background', color),
  setting(group, 'color', 'Text color', color),
  setting(group, 'buttonColor', 'Button color', color),
  setting(group, 'buttonRadius', 'Button corner radius', rounding),
];
const giveawaySettings: Setting[] = [
  setting('giveaway', 'enabled', 'Give something away', { kind: 'toggle' }, { help: 'For example a checklist or template. Appears below the video.' }),
  ...[
    setting('giveaway', 'headline', 'Heading', { kind: 'text' }),
    setting('giveaway', 'text', 'Text', { kind: 'text', multiline: true }),
    setting('giveaway', 'link', 'Link or pdf', { kind: 'file' }, { help: 'A pdf up to 1.9 MB. Whoever has the link can open it, so do not use this for something you sell.' }),
    setting('giveaway', 'buttonText', 'Button text', { kind: 'text' }),
    setting('giveaway', 'when', 'Appears', { kind: 'choice', options: { registration: 'Right away', moment: 'At a moment', end: 'At the end' } }),
  ].map((item): Setting => ({ ...item, when: ({ giveaway }) => giveaway.enabled })),
  setting('giveaway', 'at', 'Appears at', { kind: 'text', placeholder: '42:10' }, { when: ({ giveaway }) => giveaway.enabled && giveaway.when === 'moment', help: 'Minutes and seconds in the video.' }),
  setting('giveaway', 'announce', 'Mention it on the registration form', { kind: 'toggle' }, { when: ({ giveaway, webinar }) => giveaway.enabled && webinar.enabled }),
  ...cardLook('giveaway').map((item): Setting => ({ ...item, when: ({ giveaway }) => giveaway.enabled })),
];
const upsellSettings: Setting[] = [
  setting('upsell', 'enabled', 'Show an upsell', { kind: 'toggle' }, { help: 'A second offer that takes the place of the first one.' }),
  ...[
    setting('upsell', 'when', 'Appears', { kind: 'choice', options: { click: 'After a click on the offer', moment: 'At a moment' } }),
  ].map((item): Setting => ({ ...item, when: ({ upsell }) => upsell.enabled })),
  setting('upsell', 'at', 'Appears at', { kind: 'text', placeholder: '48:00' }, { when: ({ upsell }) => upsell.enabled && upsell.when === 'moment', help: 'Minutes and seconds in the video.' }),
  ...[
    setting('upsell', 'headline', 'Heading', { kind: 'text' }),
    setting('upsell', 'text', 'Text', { kind: 'text', multiline: true }),
    setting('upsell', 'buttonText', 'Button text', { kind: 'text' }),
    setting('upsell', 'link', 'Link', link, { help: 'Without a link there is no button.' }),
    setting('upsell', 'declineText', 'Text to decline', { kind: 'text' }, { help: 'Brings back the first offer. Empty: no such button.' }),
    ...cardLook('upsell'),
  ].map((item): Setting => ({ ...item, when: ({ upsell }) => upsell.enabled })),
];

/** Stops saving a webinar nobody could choose a time for. */
function checkSchedule({ enabled, schedule, times, timeZone, weekdays, soon }: PresetConfig['webinar']): void {
  if (!enabled || schedule !== 'choice') return;
  const minutes = parseTimes(times);
  if (minutes === null) throw new Error('Write the start times like 10:00, 19:30.');
  if (!isTimeZone(timeZone)) throw new Error('This time zone does not exist. Write it like Europe/Amsterdam.');
  if (!soon && (minutes.length === 0 || weekdays.length === 0)) throw new Error('Choose at least one start time and one day.');
}

/** Turning on registration also brings the other settings of the webinar preset; you can change them afterwards. */
function withWebinarDefaults(before: PresetInput, after: PresetInput): PresetInput {
  if (after.webinar?.schedule === 'choice' && !after.webinar.timeZone && before.webinar?.schedule !== 'choice') {
    return { ...after, webinar: { ...after.webinar, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone } };
  }
  if (!after.webinar?.enabled || before.webinar?.enabled) return after;
  const { controls, behavior } = builtInPresets.webinar!;
  return { ...after, controls: { ...after.controls, ...controls }, behavior: { ...after.behavior, ...behavior } };
}

/** In the preview you have to be able to jump to any moment, also before the webinar starts. */
const forPreview = ({ options, mails: _mails, ...config }: Media['config']): MediaItem => ({
  ...config, ...(options && { options: { ...options, behavior: { ...options.behavior, noSkipAhead: false }, webinar: { ...options.webinar, schedule: 'date', startsAt: '', live: false } } }),
});

const RATIOS = { '16:9': 'Landscape 16:9', '9:16': 'Portrait 9:16', '1:1': 'Square 1:1', '4:3': 'Classic 4:3', '21:9': 'Wide 21:9' };
const drawRatio = (ratio: string) => <span className="ratio" style={{ aspectRatio: ratio.replace(':', ' / ') }} />;
const PRESETS: Record<keyof typeof builtInPresets, string> = { default: 'Default player', course: 'Course', simple: 'Few buttons', minimal: 'Play button only', youtube: 'YouTube without title' };
const CAPTION_START: Record<Language, { label: string; lang: Language }> = { en: { label: 'English', lang: 'en' }, nl: { label: 'Nederlands', lang: 'nl' } };
/** Languages Cloudflare can turn into text. */
const SPOKEN = { en: 'English', nl: 'Dutch', de: 'German', fr: 'French', es: 'Spanish', it: 'Italian', pt: 'Portuguese', pl: 'Polish', cs: 'Czech', ru: 'Russian', ja: 'Japanese', ko: 'Korean' };
const POSITIONS: Record<OverlayPosition, string> = { 'top-left': 'Top left', 'top-right': 'Top right', 'bottom-left': 'Bottom left', 'bottom-right': 'Bottom right', center: 'Middle' };

export function VideoEditorPage({ id }: { id: string }) {
  const { data, error, reload } = useLoad(load);
  if (!data) return <main className="page"><Pending error={error} onRetry={reload} /></main>;
  const media = data.media.find((item) => item.id === id);
  if (!media) return <main className="page"><h1>This video no longer exists</h1><p><a href="#/videos">Go to your videos</a></p></main>;
  return <VideoEditor saved={media} styles={data.styles} settings={data.settings} />;
}

type Keyed<T> = T & { key: string };
const withKeys = <T extends object>(items: T[] | undefined): Array<Keyed<T>> => (items ?? []).map((item) => ({ ...item, key: crypto.randomUUID() }));
const withoutKeys = <T extends object>(items: Array<Keyed<T>>): T[] => items.map(({ key: _key, ...item }) => item as unknown as T);

/** Drops empty values, so the saved video holds only real choices. */
function tidy(config: Media['config']): Media['config'] {
  return Object.fromEntries(Object.entries(config).filter(([, value]) => value !== undefined && value !== '' && value !== false && !(Array.isArray(value) && value.length === 0))) as unknown as Media['config'];
}

function linkError(src: string): string | null {
  try {
    parseSource(src);
    return null;
  } catch (error) {
    return messageOf(error);
  }
}

function VideoEditor({ saved, styles, settings }: { saved: Media; styles: SavedStyle[]; settings: Settings }) {
  const [title, setTitle] = useState(saved.title);
  const [link, setLink] = useState(() => (typeof saved.config.src === 'string' ? saved.config.src : saved.config.src.id));
  const [base, setBase] = useState(saved.config);
  const [published, setPublished] = useState(saved.published);
  const [isPrivate, setPrivate] = useState(saved.private);
  const [isProtected, setProtected] = useState(saved.protected);
  const [chapters, setChapters] = useState(() => withKeys(saved.config.chapters));
  const [captions, setCaptions] = useState(() => withKeys(saved.config.captions));
  const [overlays, setOverlays] = useState(saved.config.overlays ?? []);
  const [controller, setController] = useState<PlayerController | null>(null);
  /** The source the lock is actually on right now; the preview plays it through the protected route. */
  const [lockedSrc, setLockedSrc] = useState(saved.protected ? saved.config.src : null);
  const [group, setGroup] = useState<string | null>('Video');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<{ text: string; snapshot: string } | null>(null);

  const invalid = linkError(link);
  // While typing, the preview stays on the last usable link.
  const config = tidy({ ...base, chapters: withoutKeys<Chapter>(chapters), captions: withoutKeys<CaptionTrack>(captions).filter((track) => track.src), overlays });
  const snapshot = JSON.stringify({ title, link, config, published, isPrivate, isProtected });
  const [stored, setStored] = useState(snapshot);
  const dirty = snapshot !== stored;
  useUnsavedGuard(dirty);
  // An error belongs to the input at that time and disappears once it changes.
  const error = failure?.snapshot === snapshot ? failure.text : null;

  const patch = (changes: Partial<Media['config']>) => setBase((current) => ({ ...current, ...changes }));
  const options = base.options ?? {};
  const setOptions = (next: NonNullable<MediaItem['options']>) => patch({ options: next });
  const source = parseSource(base.src);
  const ownAudio = storedAudioId(base.src) !== null;
  const canLock = ownAudio || (source.type === 'cloudflare' && settings.connections.stream);
  const preview = playable({ id: saved.id, config: forPreview(config), protected: config.src === lockedSrc });
  const effective = mergePresets(defaultTexts(settings.language), options);
  const chosen = typeof base.preset === 'string' ? base.preset : '';
  const styleId = chosen || settings.defaultStyle || '';
  const style = styles.find((item) => item.id === styleId)?.config ?? (chosen in builtInPresets ? chosen : undefined);
  const now = () => formatTime(controller?.getState().currentTime ?? 0);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setFailure(null);
    try {
      await action();
    } catch (cause) {
      setFailure({ text: messageOf(cause), snapshot });
    }
    setBusy(false);
  };
  const save = () => run(async () => {
    if (invalid) throw new Error(invalid);
    if (!title.trim()) throw new Error('Give the video a title.');
    const wrong = chapters.find((chapter) => parseTime(chapter.time) === null || !chapter.title.trim());
    if (wrong) throw new Error(`Chapter "${wrong.title || wrong.time}" is missing a title or a time such as 1:20.`);
    const { stickyOffer, giveaway, upsell } = effective;
    if (stickyOffer.enabled && parseTime(stickyOffer.at) === null) throw new Error('The time of the offer that stays must look like 42:10.');
    if (giveaway.enabled && giveaway.when === 'moment' && parseTime(giveaway.at) === null) throw new Error('The time of the giveaway must look like 42:10.');
    if (giveaway.enabled && !giveaway.link) throw new Error('The giveaway has no link or pdf yet.');
    if (upsell.enabled && upsell.when === 'moment' && parseTime(upsell.at) === null) throw new Error('The time of the upsell must look like 42:10.');
    if (upsell.enabled && upsell.when === 'click' && !stickyOffer.enabled && !effective.callToAction.enabled) throw new Error('An upsell after a click needs an offer to click on first.');
    checkSchedule(effective.webinar);
    await api.saveMedia({ id: saved.id, title, config, published, private: isPrivate, protected: isProtected });
    setStored(snapshot);
    setLockedSrc(isProtected ? config.src : null);
  });
  const remove = () => {
    if (window.confirm(`Delete "${title}"? The player will disappear everywhere. The file at the video service stays.`)) {
      void run(async () => { await api.deleteMedia(saved.id); setStored(snapshot); go('videos'); });
    }
  };

  return (
    <main className="editor">
      <EditorBar back="#/videos" backLabel="Back to your videos" title={title || 'Video'} dirty={dirty} busy={busy} error={error} onSave={() => void save()}><Status published={published} /></EditorBar>
      <div className="hall">
        <Stage key={preview.src === config.src ? 'open' : 'locked'} media={{ language: settings.language, ...preview }} title={title} style={style} webinar={effective.webinar.enabled ? options.webinar : undefined} onController={setController} />
      </div>
      <Timeline controller={controller} chapters={config.chapters ?? []} overlays={overlays} config={effective}
        onOpen={(next, percent) => { setGroup(next); if (controller) void jumpTo(controller, percent); }} />
      <Groups label="Video settings" active={group} onActive={setGroup} groups={[
        { title: 'Video', content: (
          <>
            <Toggle label="Published" checked={published} onChange={setPublished} help={published ? undefined : 'Only you can see this video while you are signed in.'} />
            <Text label="Title" value={title} onChange={setTitle} />
            {!ownAudio && <Text label="Video link" value={link} onChange={(value) => { setLink(value); if (!linkError(value)) patch({ src: value.trim() }); }} />}
            {invalid && <Notice>{invalid}</Notice>}
            <div className="field">
              <label htmlFor="style">Style</label>
              <select id="style" value={chosen} onChange={(event) => patch({ preset: event.currentTarget.value || undefined })}>
                <option value="">Default{settings.defaultStyle ? `: ${styles.find((item) => item.id === settings.defaultStyle)?.name ?? ''}` : ''}</option>
                {styles.length > 0 && <optgroup label="Your styles">{styles.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</optgroup>}
                <optgroup label="Built in">{Object.entries(PRESETS).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</optgroup>
              </select>
              <small><a href={styles.some((item) => item.id === styleId) ? `#/styles/${styleId}` : '#/styles'}>Edit style</a></small>
            </div>
            {source.type !== 'audio' && <Choice label="Aspect ratio" value={base.aspectRatio ?? '16:9'} options={RATIOS} draw={drawRatio} onChange={(aspectRatio) => patch({ aspectRatio })} />}
            <Text label="Description" value={base.description ?? ''} multiline help="For Google and the shareable page." onChange={(description) => patch({ description })} />
            <button type="button" className="quiet danger" disabled={busy} onClick={remove}>Delete video</button>
          </>
        ) },
        { title: 'Security', content: (
          <>
            {!canLock && <Notice tone="info">{source.type === 'cloudflare' ? 'Connect Cloudflare Stream first. The guide explains how.' : 'This can be downloaded and no player can stop that: the service hands it out itself. Upload a video to Cloudflare, or an mp3 here, to lock it.'}</Notice>}
            <Toggle label="Copy lock" checked={isProtected} disabled={ownAudio || (!canLock && !isProtected)} onChange={(on) => { setProtected(on); if (!on) setPrivate(false); }}
              help={ownAudio ? 'Uploaded audio is always locked: it arrives encrypted, without a link to download.' : 'The video arrives encrypted, without a link to download. A code in the picture helps you trace a leak.'} />
            <Toggle label="Members only" checked={isPrivate} disabled={!canLock && !isPrivate} onChange={(on) => { setPrivate(on); if (on) setProtected(true); }}
              help="Only people signed in to your website can watch. Your website has to confirm that to the video server." />
            <small>This does not stop {ownAudio ? 'audio' : 'screen'} recordings. <a href="#/security">What the copy lock does and does not do</a></small>
          </>
        ) },
        { title: 'Picture', content: (
          <>
            <ImageField label="Poster image" value={base.poster} help="Empty: the image from the video service." onChange={(poster) => patch({ poster })} />
            {source.type !== 'audio' && !isProtected && (
              <Text label="Pictures on the timeline" value={base.thumbnails ?? ''} help={source.type === 'cloudflare' ? 'Empty: Cloudflare makes them.' : 'Link to a VTT file with thumbnails.'} onChange={(thumbnails) => patch({ thumbnails: thumbnails.trim() || undefined })} />
            )}
            <Toggle label="Play muted as a preview" checked={base.mutedPreview ?? false} help="A click starts the video from the beginning, with sound." onChange={(mutedPreview) => patch({ mutedPreview })} />
            {base.mutedPreview && (
              <>
                <Range label="Preview length" value={base.previewSeconds ?? 0} min={0} max={60} unit={base.previewSeconds ? ' s' : ' (whole video)'} onChange={(previewSeconds) => patch({ previewSeconds: previewSeconds || undefined })} />
                <ImageField label="Image over the preview" value={base.previewImage} onChange={(previewImage) => patch({ previewImage })} />
                <Toggle label="Show captions in the preview" checked={base.previewCaptions ?? false} onChange={(previewCaptions) => patch({ previewCaptions })} />
              </>
            )}
            <Toggle label="Start right away with sound" checked={base.autoplay ?? false} help="Browsers often block this; the start button then stays visible." onChange={(autoplay) => patch({ autoplay })} />
          </>
        ) },
        { title: 'Chapters', content: (
          <>
            {chapters.map((chapter) => (
              <div className="row" key={chapter.key}>
                <input aria-label="Time" className="time" value={typeof chapter.time === 'number' ? formatTime(chapter.time) : chapter.time} onChange={(event) => { const time = event.currentTarget.value; setChapters((list) => list.map((item) => (item.key === chapter.key ? { ...item, time } : item))); }} />
                <input aria-label="Chapter title" value={chapter.title} onChange={(event) => { const text = event.currentTarget.value; setChapters((list) => list.map((item) => (item.key === chapter.key ? { ...item, title: text } : item))); }} />
                <button type="button" className="quiet" aria-label={`Delete chapter ${chapter.title}`} onClick={() => setChapters((list) => list.filter((item) => item.key !== chapter.key))}>Remove</button>
              </div>
            ))}
            <button type="button" onClick={() => setChapters((list) => [...list, { key: crypto.randomUUID(), time: now(), title: '' }])}>Add chapter</button>
            <small>A new chapter gets the time the preview is at now.</small>
          </>
        ) },
        { title: 'Captions', content: (
          <>
            {captions.map((track) => (
              <div className="row" key={track.key}>
                <input aria-label="Language name" value={track.label} onChange={(event) => { const label = event.currentTarget.value; setCaptions((list) => list.map((item) => (item.key === track.key ? { ...item, label } : item))); }} />
                <input aria-label="Language code" className="time" value={track.lang} onChange={(event) => { const lang = event.currentTarget.value; setCaptions((list) => list.map((item) => (item.key === track.key ? { ...item, lang } : item))); }} />
                <button type="button" className="quiet" aria-label={`Delete captions ${track.label}`} onClick={() => setCaptions((list) => list.filter((item) => item.key !== track.key))}>Remove</button>
              </div>
            ))}
            <Upload label="Upload captions" accept=".vtt,.srt,text/vtt" prepare={(file) => new Blob([file], { type: 'text/vtt' })}
              onUploaded={(src) => setCaptions((list) => [...list, { key: crypto.randomUUID(), src, ...CAPTION_START[settings.language] }])} />
            {source.type === 'cloudflare' && settings.connections.stream && <GenerateCaptions id={saved.id} language={settings.language} />}
          </>
        ) },
        { title: 'Overlays', content: (
          <>
            {overlays.map((overlay) => (
              <OverlayFields key={overlay.id} overlay={overlay} onChange={(next) => setOverlays((list) => list.map((item) => (item.id === overlay.id ? next : item)))} onRemove={() => setOverlays((list) => list.filter((item) => item.id !== overlay.id))} />
            ))}
            <button type="button" onClick={() => setOverlays((list) => [...list, { id: crypto.randomUUID(), text: 'New text', from: now(), position: 'top-left' }])}>Add text or image</button>
          </>
        ) },
        { title: 'Webinar', content: (
          <>
            <SettingsFields settings={webinarSettings} config={options} onChange={(next) => setOptions(withWebinarDefaults(options, next))} />
            <SettingsFields settings={stickySettings} config={options} onChange={setOptions} />
          </>
        ) },
        { title: 'Webinar emails', content: effective.webinar.enabled
          ? (
            <MailFields id={saved.id} title={title} language={base.language ?? settings.language} mails={base.mails} preset={mergePresets(defaultTexts(settings.language), style ? resolvePreset(style) : {}, options)}
              blocked={!settings.connections.email ? 'connection' : settings.mail.address ? null : 'sender'} dirty={dirty} onChange={(mails) => patch({ mails })} />
          )
          : <Notice tone="info">Turn on the registration under Webinar first. The emails go to the people who register.</Notice> },
        { title: 'Giveaway', content: <SettingsFields settings={giveawaySettings} config={options} onChange={setOptions} /> },
        { title: 'Upsell', content: <SettingsFields settings={upsellSettings} config={options} onChange={setOptions} /> },
        { title: 'Email form', content: <SettingsFields settings={emailSettings} config={options} onChange={setOptions} /> },
        { title: 'Offer', content: <SettingsFields settings={offerSettings} config={options} onChange={setOptions} /> },
        { title: 'Bar below', content: <SettingsFields settings={barSettings} config={options} onChange={setOptions} /> },
        { title: 'Embed', content: (
          <EmbedCode kind="video" id={saved.id} title={saved.title} locked={isProtected} published={published} hasSites={settings.sites.length > 0}
            size={source.type === 'audio' ? 'height:160px' : `aspect-ratio:${(base.aspectRatio ?? '16:9').replace(':', '/')}`} />
        ) },
      ]} />
    </main>
  );
}

function OverlayFields({ overlay, onChange, onRemove }: { overlay: TimedOverlay; onChange: (overlay: TimedOverlay) => void; onRemove: () => void }) {
  const set = (changes: Partial<TimedOverlay>) => onChange({ ...overlay, ...changes });
  const time = (value: number | string | undefined) => (typeof value === 'number' ? formatTime(value) : (value ?? ''));
  return (
    <div className="overlay-fields">
      <Text label="Text" value={overlay.text ?? ''} onChange={(text) => set({ text })} />
      <ImageField label="Image" value={overlay.image} onChange={(image) => set({ image })} />
      <Text label="Link" type="url" placeholder="https://…" value={overlay.link ?? ''} onChange={(link) => set({ link: link || undefined })} />
      <div className="row">
        <Text label="From" value={time(overlay.from)} onChange={(from) => set({ from })} />
        <Text label="To" value={time(overlay.to)} placeholder="end" onChange={(to) => set({ to: to || undefined })} />
      </div>
      <Choice label="Position" value={overlay.position ?? 'top-left'} options={POSITIONS} onChange={(position) => set({ position: position as OverlayPosition })} />
      <button type="button" className="quiet danger" onClick={onRemove}>Delete</button>
    </div>
  );
}

function GenerateCaptions({ id, language }: { id: string; language: Language }) {
  const [spoken, setSpoken] = useState<string>(language);
  const [status, setStatus] = useState<{ text: string; tone: 'info' | 'error' } | null>(null);
  const generate = async () => {
    setStatus({ text: 'Requesting', tone: 'info' });
    try {
      await api.createCaptions(id, spoken);
      setStatus({ text: 'Cloudflare is now creating captions. They will appear in the player automatically.', tone: 'info' });
    } catch (cause) {
      setStatus({ text: messageOf(cause), tone: 'error' });
    }
  };
  return (
    <>
      <Choice label="Spoken language" value={spoken} options={SPOKEN} onChange={setSpoken} />
      <button type="button" onClick={() => void generate()}>Create captions</button>
      {status && <Notice tone={status.tone}>{status.text}</Notice>}
    </>
  );
}
