import { useState } from 'react';
import { Loader, mergePresets, PrestigePlayer, styleVariables, type MediaItem, type PlayerController, type PresetInput } from '../src';
import { forgetEmailGiven, saveRegistration } from '../src/core/storage';

export const SAMPLE: MediaItem = {
  src: 'https://customer-m033z5x00ks6nunl.cloudflarestream.com/b236bde30eb07b9d01318940e5fc3eda/manifest/video.m3u8',
  chapters: [{ time: 0, title: 'Start' }, { time: 10, title: 'Middle' }, { time: 22, title: 'End' }],
};

const PREVIEW_ID = 'sample';
const forgetForms = () => { forgetEmailGiven(); saveRegistration(PREVIEW_ID, null); };

const DEMO_VIEWER = { email: 'viewer@example.com', name: 'Sample viewer', id: '1024' };

/** Jumps to a percentage of the video, even if it has not loaded yet. */
export async function jumpTo(controller: PlayerController, percent: number): Promise<void> {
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
  onController?: (controller: PlayerController | null) => void;
  /** Fills in the watermark and viewer details with a sample viewer. */
  demoViewer?: boolean;
}

/** Live preview next to the settings. What happens here does not count in the analytics. */
export function Stage({ media, title, style, onController, demoViewer }: StageProps) {
  const [view, setView] = useState<'player' | 'loading'>('player');
  const [run, setRun] = useState(() => { forgetForms(); return 0; });
  const [controller, setController] = useState<PlayerController | null>(null);
  const [receive] = useState(() => (next: PlayerController | null) => { setController(next); onController?.(next); });
  const restart = () => { forgetForms(); setView('player'); setRun(run + 1); };
  const act = (action: (target: PlayerController) => void) => {
    setView('player');
    if (view === 'player' && controller) action(controller);
  };
  const look = mergePresets(typeof style === 'object' ? style : undefined, media.options).style;

  return (
    <section className="stage" aria-label="Preview">
      <div className="screen">
        {view === 'loading'
          ? <div className="pp" style={styleVariables(look)}><div className="pp-stage"><Loader style={look} label="Preview of the loading indicator" /></div></div>
          : (
            <PrestigePlayer key={`${run}|${media.mutedPreview ?? false}|${media.options?.webinar?.enabled ?? false}`} {...media} autoplay={false} title={title} videoId={PREVIEW_ID} {...(style !== undefined && { preset: style })} onController={receive}
              onEmail={() => undefined} {...(demoViewer && { viewer: DEMO_VIEWER })} />
          )}
      </div>
      <div className="stage-actions" role="group" aria-label="Preview state">
        <button type="button" onClick={restart}>Start screen</button>
        <button type="button" onClick={() => act((target) => { target.setMuted(true); void target.play(); })} disabled={view === 'loading'}>Play</button>
        <button type="button" aria-pressed={view === 'loading'} onClick={() => setView(view === 'loading' ? 'player' : 'loading')}>Loading indicator</button>
      </div>
    </section>
  );
}
