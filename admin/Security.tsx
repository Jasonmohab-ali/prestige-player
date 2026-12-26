import { useState, type FormEvent } from 'react';
import { parseSource } from '../src';
import { api, messageOf, playable, useLoad, when, type Media, type PlayRecord } from './api';
import { Icon } from './icons';
import { Notice, Pending, Thumb } from './ui';
import { SERVICES } from './Videos';

const load = async (signal: AbortSignal) => {
  const [media, settings] = await Promise.all([api.media(signal), api.settings(signal)]);
  return { media, canLock: settings.connections.stream };
};

/** Wat open staat en op slot kan eerst, dan wat niet op slot kan, dan wat al op slot zit. */
const urgency = (media: Media) => (media.protected ? 2 : parseSource(media.config.src).type === 'cloudflare' ? 0 : 1);

/** Overzicht van wat er wel en niet op slot zit, en het opzoeken van een kijkcode uit een gelekte opname. */
export function Security() {
  const { data, error, reload, set } = useLoad(load);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const lock = async (media: Media) => {
    if (!data) return;
    setBusy(media.id);
    setFailed(null);
    try {
      const saved = await api.saveMedia({ ...media, protected: true });
      set({ ...data, media: data.media.map((item) => (item.id === saved.id ? saved : item)) });
    } catch (cause) {
      setFailed(messageOf(cause));
    }
    setBusy(null);
  };
  return (
    <main className="page">
      <h1>Beveiliging</h1>
      <FindCode example={data?.media.find((item) => item.protected)} />
      <section aria-labelledby="sloten">
        <h2 id="sloten">Welke video's op slot zitten</h2>
        {failed && <Notice>{failed}</Notice>}
        {!data ? <Pending error={error} onRetry={reload} /> : data.media.length === 0 ? <p>Je hebt nog geen video's.</p> : (
          <>
            {!data.canLock && <Notice tone="info">Het kopieerslot werkt pas als de koppeling met Cloudflare Stream aanstaat. In de handleiding staat hoe.</Notice>}
            <ul className="locks">
              {[...data.media].sort((a, b) => urgency(a) - urgency(b)).map((media) => {
                const { type } = parseSource(media.config.src);
                return (
                  <li key={media.id} data-locked={media.protected || undefined}>
                    <Thumb config={playable(media)} />
                    <a href={`#/videos/${media.id}`}>{media.title}</a>
                    {media.protected
                      ? <span className="locked"><Icon name="beveiliging" />{media.private ? 'Op slot, alleen voor leden' : 'Op slot'}</span>
                      : type === 'cloudflare'
                        ? <><span className="unlocked"><Icon name="open" />Te downloaden</span>{data.canLock && <button type="button" disabled={busy !== null} aria-label={`${media.title} op slot zetten`} onClick={() => void lock(media)}>{busy === media.id ? 'Bezig' : 'Op slot zetten'}</button>}</>
                        : <span className="unlocked"><Icon name="open" />Te downloaden, kan niet op slot via {SERVICES[type]}</span>}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
      <section aria-labelledby="grens" className="limits">
        <h2 id="grens">Wat het kopieerslot doet</h2>
        <div>
          <h3>Dit houdt het tegen</h3>
          <ul><li>Rechtsklikken en opslaan</li><li>De videolink uit de ontwikkelaarstools halen</li><li>Download-extensies die zoeken naar een videobestand of stream</li><li>De link doorsturen, als de video alleen voor leden is</li><li>Het watermerk weghalen: de video stopt dan</li></ul>
        </div>
        <div>
          <h3>Dit houdt het niet tegen</h3>
          <ul><li>Het scherm opnemen of filmen. Het watermerk laat dan wel zien wie het was.</li><li>Speciale software die het beeld uit de speler zelf aftapt. Daartegen helpt alleen betaalde DRM.</li></ul>
        </div>
      </section>
    </main>
  );
}

function FindCode({ example }: { example: Media | undefined }) {
  const [code, setCode] = useState('');
  const [found, setFound] = useState<PlayRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setFound(null);
    setError(null);
    try {
      setFound(await api.findPlay(code.trim()));
    } catch (cause) {
      setError(messageOf(cause));
    }
    setBusy(false);
  };
  return (
    <section className="find-code" aria-labelledby="lek">
      <div>
        <h2 id="lek">Video gelekt? Zoek op wie er keek</h2>
        <p>In elke beveiligde video staat een code van zes tekens. Vul hem in zoals hij in de opname te zien is.</p>
        <form onSubmit={(event) => void submit(event)}>
          <span className="code"><input aria-label="Kijkcode" placeholder="K7PQ2M" value={code} onChange={(event) => setCode(event.currentTarget.value.toUpperCase())} required maxLength={6} autoComplete="off" spellCheck={false} /></span>
          <button type="submit" className="primary" disabled={busy}>Opzoeken</button>
        </form>
        {error && <Notice>{error}</Notice>}
        {found && <p className="found" role="status"><strong>{found.viewer ?? 'Een kijker zonder account'}</strong> opende "{found.title ?? 'een verwijderde video'}" op {when(found.created_at)}.</p>}
      </div>
      <figure>
        {example ? <Thumb config={playable(example)}><b>{code || 'K7PQ2M'}</b></Thumb> : <span className="thumb"><b>{code || 'K7PQ2M'}</b></span>}
        <figcaption>Zo staat de code in beeld.</figcaption>
      </figure>
    </section>
  );
}
