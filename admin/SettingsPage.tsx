import { useState } from 'react';
import type { Language } from '../src';
import { api, messageOf, useLoad, type SavedStyle, type Settings } from './api';
import { useUnsavedGuard } from './route';
import { Choice, Pending, SaveBar, Text, Toggle } from './ui';

const load = async (signal: AbortSignal) => {
  const [settings, styles] = await Promise.all([api.settings(signal), api.styles(signal)]);
  return { settings, styles };
};

export function SettingsPage() {
  const { data, error, reload } = useLoad(load);
  return <main className="page narrow"><h1>Settings</h1>{data ? <Form {...data} /> : <Pending error={error} onRetry={reload} />}</main>;
}

function Form({ settings, styles }: { settings: Settings; styles: SavedStyle[] }) {
  const [saved, setSaved] = useState(settings);
  const [sites, setSites] = useState(settings.sites.join('\n'));
  const [defaultStyle, setDefaultStyle] = useState(settings.defaultStyle ?? '');
  const [language, setLanguage] = useState(settings.language);
  const [trackViewers, setTrackViewers] = useState(settings.trackViewers);
  const [mail, setMail] = useState(settings.mail);
  const [tags, setTags] = useState(settings.tags);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = sites !== saved.sites.join('\n') || defaultStyle !== (saved.defaultStyle ?? '') || language !== saved.language || trackViewers !== saved.trackViewers || JSON.stringify({ mail, tags }) !== JSON.stringify({ mail: saved.mail, tags: saved.tags });
  useUnsavedGuard(dirty);
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const next = await api.saveSettings({ sites: sites.split('\n').map((site) => site.trim()).filter(Boolean), defaultStyle: defaultStyle || null, language, trackViewers, mail, tags });
      setSaved(next);
      setMail(next.mail);
      setTags(next.tags);
      setSites(next.sites.join('\n'));
    } catch (cause) {
      setError(messageOf(cause));
    }
    setBusy(false);
  };
  return (
    <div className="stack">
      <Text label="Websites allowed to use the player" value={sites} multiline onChange={setSites} help="One address per line, for example https://yourdomain.com. With and without www are two addresses. For an app made with Capacitor: capacitor://localhost and https://localhost. For the iframe you only need this for videos with a copy lock." />
      <div className="field"><label htmlFor="default-style">Default style</label>
        <select id="default-style" value={defaultStyle} onChange={(event) => setDefaultStyle(event.currentTarget.value)}><option value="">None</option>{styles.map((style) => <option key={style.id} value={style.id}>{style.name}</option>)}</select>
      </div>
      <Choice label="Language of the player" value={language} options={{ en: 'English', nl: 'Nederlands' }} onChange={(value) => setLanguage(value as Language)} />
      <Toggle label="Keep what each viewer watches" checked={trackViewers} onChange={setTrackViewers}
        help="For people who filled in the email form or are signed in to your website. This is personal data: mention it in your privacy statement." />
      <h2>Sender of the webinar emails</h2>
      <Text label="Name" value={mail.name} onChange={(name) => setMail({ ...mail, name })} />
      <Text label="Email address" type="email" value={mail.address} placeholder="hello@yourdomain.com" onChange={(address) => setMail({ ...mail, address })}
        help="An address on the domain you set up in Cloudflare Email Service. Empty: no emails are sent." />
      <Text label="Replies go to" type="email" value={mail.replyTo} onChange={(replyTo) => setMail({ ...mail, replyTo })} help="Empty: to the address above." />
      <h2>Measurement on shareable pages</h2>
      <p className="hint">Visitors first see a question and nothing loads until they agree. Videos for members only are never measured. On your own website the player uses the tags you already have there; the code is with each video under Embed.</p>
      <Text label="Google Analytics measurement ID" value={tags.measurementId} placeholder="G-XXXXXXXXXX" onChange={(measurementId) => setTags({ ...tags, measurementId })} help="In Google Analytics under Admin, Data streams." />
      <Text label="Meta Pixel ID" value={tags.pixelId} placeholder="123456789012345" onChange={(pixelId) => setTags({ ...tags, pixelId })} help="In Meta Events Manager. Only fill this in if you advertise on Facebook or Instagram." />
      <Text label="Address of your privacy statement" type="url" value={tags.privacyUrl} placeholder="https://yourdomain.com/privacy" onChange={(privacyUrl) => setTags({ ...tags, privacyUrl })} help="Needed as soon as you measure." />
      <h2>Connections</h2>
      <dl className="connections">
        <div><dt>Cloudflare Stream</dt><dd>{saved.connections.stream ? 'On: uploading, locking and creating captions' : 'Off: videos cannot be locked'}</dd></div>
        <div><dt>Audio storage</dt><dd>{saved.connections.audio ? 'On: uploading and locking mp3 files' : 'Off: audio cannot be locked'}</dd></div>
        <div><dt>Email</dt><dd>{saved.connections.email ? saved.mail.address ? 'On: you write the emails with each webinar' : 'Connected, but the sender is still missing' : 'Off: webinars send no emails'}</dd></div>
        <div><dt>Other software</dt><dd>{saved.connections.webhook ? 'On: new email addresses and watch progress are passed on' : 'Off: email addresses and watch progress stay here'}</dd></div>
      </dl>
      <p className="hint">You set up connections and the password in Cloudflare. The steps are in the guide.</p>
      <SaveBar dirty={dirty} busy={busy} error={error} onSave={() => void save()} />
    </div>
  );
}
