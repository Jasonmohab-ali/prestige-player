import { PrestigePlayer, type PresetInput } from '../src';
import { api, useLoad } from './api';
import { SAMPLE } from './Stage';
import { themes } from './style-settings';
import { Pending } from './ui';

const load = async (signal: AbortSignal) => {
  const [styles, settings] = await Promise.all([api.styles(signal), api.settings(signal)]);
  return { styles, settings };
};

/** Real player used as a picture: it cannot be operated, the card itself is the link. */
function StyleCard({ href, name, note, config }: { href: string; name: string; note?: string | undefined; config: PresetInput }) {
  return (
    <a className="style-card" href={href}>
      <span className="style-look" inert><PrestigePlayer {...SAMPLE} preset={config} /></span>
      <span className="style-name"><strong>{name}</strong>{note && <span>{note}</span>}</span>
    </a>
  );
}

export function Styles() {
  const { data, error, reload } = useLoad(load);
  return (
    <main className="page">
      <h1>Styles</h1>
      <p className="lead">A style decides what the player looks like and which buttons it has. Change it, and every video with this style changes too.</p>
      {!data ? <Pending error={error} onRetry={reload} /> : (
        <>
          {data.styles.length > 0 && (
            <section aria-labelledby="own"><h2 id="own">Your styles</h2>
              <div className="styles">
                {data.styles.map((style) => (
                  <StyleCard key={style.id} href={`#/styles/${style.id}`} name={style.name} config={style.config} note={style.id === data.settings.defaultStyle ? 'Default' : undefined} />
                ))}
              </div>
            </section>
          )}
          <section aria-labelledby="new"><h2 id="new">Start a new style from</h2>
            <div className="styles">{Object.entries(themes).map(([id, theme]) => <StyleCard key={id} href={`#/styles/new:${id}`} name={theme.name} config={theme.config} />)}</div>
          </section>
        </>
      )}
    </main>
  );
}
