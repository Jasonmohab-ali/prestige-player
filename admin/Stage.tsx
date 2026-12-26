import { useState } from 'react';
import { Loader, mergePresets, PrestigePlayer, styleVariables, type MediaItem, type PlayerController, type PresetInput } from '../src';
import { forgetEmailGiven } from '../src/core/storage';
import { api } from './api';

export const SAMPLE: MediaItem = {
  src: 'https://customer-m033z5x00ks6nunl.cloudflarestream.com/b236bde30eb07b9d01318940e5fc3eda/manifest/video.m3u8',
  chapters: [{ time: 0, title: 'Begin' }, { time: 10, title: 'Midden' }, { time: 22, title: 'Einde' }],
};

const DEMO_VIEWER = { email: 'kijker@voorbeeld.nl', name: 'Voorbeeldkijker', id: '1024' };

/** Springt naar een percentage van de video, ook als die nog niet geladen is. */
async function jumpTo(controller: PlayerController, percent: number): Promise<void> {
  await controller.load();
  const jump = () => {
    const { duration } = controller.getState();
    if (duration <= 0) return false;
    controller.jump(Math.max(0, (duration * percent) / 100 - 1.5));
    return true;
  };
  if (jump()) return;
  const stop = controller.subscribe(() => { if (jump()) stop(); });
}

interface StageProps {
  media: MediaItem;
  title: string;
  style: PresetInput | string | undefined;
  /** Momenten waar je vanaf hier naartoe kunt, zoals het aanbod. */
  moments?: Array<{ label: string; at: number }>;
  /** Alleen bij een opgeslagen, afgeschermde video. */
  privateId?: string | undefined;
  onController?: (controller: PlayerController | null) => void;
  /** Vult watermerk en gegevens in met een voorbeeldkijker. */
  demoViewer?: boolean;
}

/** Live voorbeeld naast de instellingen. Wat hier gebeurt, telt niet mee in de kijkcijfers. */
export function Stage({ media, title, style, moments = [], privateId, onController, demoViewer }: StageProps) {
  const [view, setView] = useState<'player' | 'loading'>('player');
  const [run, setRun] = useState(() => { forgetEmailGiven(); return 0; });
  const [controller, setController] = useState<PlayerController | null>(null);
  const [getToken] = useState(() => async () => (await api.watchToken(privateId ?? '')).token);
  const [receive] = useState(() => (next: PlayerController | null) => { setController(next); onController?.(next); });
  const restart = () => { forgetEmailGiven(); setView('player'); setRun(run + 1); };
  const act = (action: (target: PlayerController) => void) => {
    setView('player');
    if (view === 'player' && controller) action(controller);
  };
  const look = mergePresets(typeof style === 'object' ? style : undefined, media.options).style;

  return (
    <section className="stage" aria-label="Voorbeeld">
      <div className="screen">
        {view === 'loading'
          ? <div className="pp" style={styleVariables(look)}><div className="pp-stage"><Loader style={look} label="Voorbeeld van het laadsymbool" /></div></div>
          : (
            <PrestigePlayer key={`${run}|${media.mutedPreview ?? false}`} {...media} autoplay={false} title={title} videoId="voorbeeld" {...(style !== undefined && { preset: style })} onController={receive}
              onEmail={() => undefined} {...(demoViewer && { viewer: DEMO_VIEWER })} {...(privateId && { getToken })} />
          )}
      </div>
      <div className="stage-actions" role="group" aria-label="Voorbeeld bekijken">
        <button type="button" onClick={restart}>Startscherm</button>
        <button type="button" onClick={() => act((target) => { target.setMuted(true); void target.play(); })} disabled={view === 'loading'}>Afspelen</button>
        <button type="button" aria-pressed={view === 'loading'} onClick={() => setView(view === 'loading' ? 'player' : 'loading')}>Laadsymbool</button>
        {moments.map(({ label, at }) => <button key={label} type="button" disabled={view === 'loading'} onClick={() => act((target) => void jumpTo(target, at))}>{label}</button>)}
      </div>
    </section>
  );
}
