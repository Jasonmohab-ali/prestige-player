import { PrestigePlayer, type PresetInput } from '../src';
import { api, useLoad } from './api';
import { SAMPLE } from './Stage';
import { themes } from './style-settings';
import { Pending } from './ui';

const load = async (signal: AbortSignal) => {
  const [styles, settings] = await Promise.all([api.styles(signal), api.settings(signal)]);
  return { styles, settings };
};

/** Echte speler als plaatje: niet te bedienen, de kaart zelf is de link. */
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
      <h1>Stijlen</h1>
      <p className="lead">Een stijl bepaalt hoe de speler eruitziet en welke knoppen erin zitten. Pas je hem aan, dan verandert elke video met deze stijl mee.</p>
      {!data ? <Pending error={error} onRetry={reload} /> : (
        <>
          {data.styles.length > 0 && (
            <section aria-labelledby="eigen"><h2 id="eigen">Jouw stijlen</h2>
              <div className="styles">
                {data.styles.map((style) => (
                  <StyleCard key={style.id} href={`#/stijlen/${style.id}`} name={style.name} config={style.config} note={style.id === data.settings.defaultStyle ? 'Standaard' : undefined} />
                ))}
              </div>
            </section>
          )}
          <section aria-labelledby="nieuw"><h2 id="nieuw">Nieuwe stijl beginnen met</h2>
            <div className="styles">{Object.entries(themes).map(([id, theme]) => <StyleCard key={id} href={`#/stijlen/nieuw:${id}`} name={theme.name} config={theme.config} />)}</div>
          </section>
        </>
      )}
    </main>
  );
}
