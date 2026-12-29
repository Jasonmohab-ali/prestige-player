import { useId, useState, type ReactNode } from 'react';
import { searchCues } from '../core/captions';
import { formatTime } from '../core/time';
import type { ControlsConfig } from '../core/types';
import { usePlayer, usePlayerState } from './context';
import {
  CaptionsIcon, ChaptersIcon, ExitFullscreenIcon, ForwardIcon, FullscreenIcon, MutedIcon, PauseIcon, PipIcon, PlayIcon,
  QualityIcon, ReplayIcon, RewindIcon, SearchIcon, VolumeIcon,
} from './icons';
import { Menu, MenuOption } from './Menu';
import { chapterAt, Progress, type ResolvedChapter } from './Progress';
import type { FindThumbnail } from './Thumbnail';
import { useFocus } from './use-focus';

const RATES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

/** optional: the button disappears when the player is narrow. */
function Button({ label, onClick, children, optional }: { label: string; onClick: () => void; children: ReactNode; optional?: boolean }) {
  return <button type="button" className="pp-button" data-optional={optional || undefined} aria-label={label} title={label} onClick={onClick}>{children}</button>;
}

function PlayButton() {
  const { controller, labels } = usePlayer();
  const playing = usePlayerState((state) => state.playing);
  const ended = usePlayerState((state) => state.ended);
  const label = playing ? labels.pause : ended ? labels.replay : labels.play;
  return <Button label={label} onClick={() => controller.toggle()}>{playing ? <PauseIcon /> : ended ? <ReplayIcon /> : <PlayIcon />}</Button>;
}

function Volume() {
  const { controller, labels } = usePlayer();
  const volume = usePlayerState((state) => (state.muted ? 0 : state.volume));
  return (
    <div className="pp-volume">
      <Button label={volume === 0 ? labels.unmute : labels.mute} onClick={() => controller.setMuted(volume > 0)}>
        {volume === 0 ? <MutedIcon /> : <VolumeIcon />}
      </Button>
      <input type="range" min={0} max={1} step={0.05} value={volume} aria-label={labels.volume}
        aria-valuetext={`${Math.round(volume * 100)}%`} style={{ backgroundSize: `${volume * 100}% 100%` }}
        onKeyDown={(event) => event.stopPropagation()}
        onChange={(event) => controller.setVolume(Number(event.currentTarget.value))} />
    </div>
  );
}

function Time() {
  const { config } = usePlayer();
  const duration = usePlayerState((state) => Math.floor(state.duration));
  const time = usePlayerState((state) => Math.floor(state.currentTime));
  if (duration === 0) return <span className="pp-time">{formatTime(time)}</span>;
  return (
    <span className="pp-time">
      {config.behavior.timeDisplay === 'remaining' ? `-${formatTime(Math.max(0, duration - time))}` : `${formatTime(time)} / ${formatTime(duration)}`}
    </span>
  );
}

function ChapterMenu({ chapters }: { chapters: ResolvedChapter[] }) {
  const { controller, labels } = usePlayer();
  const current = usePlayerState((state) => chapterAt(chapters, state.currentTime)?.time);
  return (
    <Menu label={labels.chapters} icon={<ChaptersIcon />} wide>
      {(close) => chapters.map((chapter) => (
        <MenuOption key={`${chapter.time}-${chapter.title}`} selected={chapter.time === current} onSelect={() => { controller.jump(chapter.time, chapter.title); close(); }}>
          <span>{chapter.title}</span><span className="pp-option-time">{formatTime(chapter.time)}</span>
        </MenuOption>
      ))}
    </Menu>
  );
}

function CaptionMenu() {
  const { controller, labels } = usePlayer();
  const captions = usePlayerState((state) => state.captions);
  const selected = usePlayerState((state) => state.caption);
  if (captions.length === 0) return null;
  return (
    <Menu label={labels.captions} icon={<CaptionsIcon />} pressed={selected !== null}>
      {(close) => (
        <>
          <MenuOption selected={selected === null} onSelect={() => { controller.setCaption(null); close(); }}>{labels.off}</MenuOption>
          {captions.map((caption) => (
            <MenuOption key={caption.id} selected={caption.id === selected} onSelect={() => { controller.setCaption(caption.id); close(); }}>{caption.label}</MenuOption>
          ))}
        </>
      )}
    </Menu>
  );
}

function SearchPanel({ onClose }: { onClose: () => void }) {
  const { controller, config, labels } = usePlayer();
  const caption = usePlayerState((state) => state.caption);
  const [query, setQuery] = useState('');
  const inputId = useId();
  const input = useFocus<HTMLInputElement>();
  const results = searchCues(controller.getCues(), query, config.search).slice(0, 30);
  const longEnough = query.trim().length >= Math.max(1, config.search.minLength);
  return (
    <div className="pp-search">
      <label className="pp-sr" htmlFor={inputId}>{labels.search}</label>
      <input ref={input} id={inputId} type="search" value={query} placeholder={config.search.placeholder}
        onKeyDown={(event) => { if (event.key !== 'Escape') event.stopPropagation(); }}
        onChange={(event) => setQuery(event.currentTarget.value)} />
      <div className="pp-results" aria-live="polite">
        {caption === null && <p>{labels.enableCaptions}</p>}
        {caption !== null && longEnough && results.length === 0 && <p>{labels.noResults}</p>}
        {results.map((cue) => (
          <MenuOption key={`${cue.start}-${cue.text}`} selected={false} onSelect={() => { controller.jump(cue.start); onClose(); }}>
            <span>{cue.text}</span><span className="pp-option-time">{formatTime(cue.start)}</span>
          </MenuOption>
        ))}
      </div>
    </div>
  );
}

function SpeedMenu() {
  const { controller, config, labels } = usePlayer();
  const rate = usePlayerState((state) => state.rate);
  const supported = usePlayerState((state) => state.capabilities.rate);
  const rates = config.behavior.noSkipAhead ? RATES.filter((value) => value <= 1) : RATES;
  if (!supported) return null;
  return (
    <Menu label={labels.speed} icon={<span className="pp-rate">{rate}x</span>}>
      {(close) => rates.map((value) => (
        <MenuOption key={value} selected={value === rate} onSelect={() => { controller.setRate(value); close(); }}>
          {value === 1 ? labels.normal : `${value}x`}
        </MenuOption>
      ))}
    </Menu>
  );
}

function QualityMenu() {
  const { controller, labels } = usePlayer();
  const supported = usePlayerState((state) => state.capabilities.quality);
  const qualities = usePlayerState((state) => state.qualities);
  const quality = usePlayerState((state) => state.quality);
  if (!supported) return null;
  return (
    <Menu label={labels.quality} icon={<QualityIcon />}>
      {(close) => [{ id: -1, label: labels.auto }, ...qualities].map(({ id, label }) => (
        <MenuOption key={id} selected={id === quality} onSelect={() => { controller.setQuality(id); close(); }}>{label}</MenuOption>
      ))}
    </Menu>
  );
}

function PipButton() {
  const { controller, labels } = usePlayer();
  const supported = usePlayerState((state) => state.capabilities.pip);
  if (!supported) return null;
  const toggle = async () => {
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await controller.video?.requestPictureInPicture();
    } catch (error) {
      controller.emit('error', error instanceof Error ? error.message : labels.pip);
    }
  };
  return <Button optional label={labels.pip} onClick={() => void toggle()}><PipIcon /></Button>;
}

const LIVE_CONTROLS = { progress: false, rewind: false, forward: false, time: false, speed: false, chapters: false } satisfies Partial<ControlsConfig>;

interface ControlsProps {
  chapters: ResolvedChapter[];
  hidden: boolean;
  audio: boolean;
  fullscreen: boolean;
  onFullscreen: () => void;
  findThumbnail: FindThumbnail | undefined;
  popularity: number[] | undefined;
}

export function Controls({ chapters, hidden, audio, fullscreen, onFullscreen, findThumbnail, popularity }: ControlsProps) {
  const { controller, config, labels } = usePlayer();
  const live = usePlayerState((state) => state.live);
  const playing = usePlayerState((state) => state.playing);
  // During a live session the clock decides what plays, so only sound and picture can be changed.
  const show = live ? { ...config.controls, ...LIVE_CONTROLS, play: config.controls.play && !playing } : config.controls;
  return (
    <div className="pp-controls" data-hidden={hidden || undefined}>
      {show.progress && <Progress chapters={chapters} findThumbnail={findThumbnail} popularity={popularity} />}
      <div className="pp-buttons">
        {show.rewind && <Button optional label={labels.rewind} onClick={() => controller.skip(-10)}><RewindIcon /></Button>}
        {show.play && <PlayButton />}
        {show.forward && <Button optional label={labels.forward} onClick={() => controller.skip(10)}><ForwardIcon /></Button>}
        {show.time && <Time />}
        {show.volume && <Volume />}
        <span className="pp-spacer" />
        {config.search.enabled && !live && <SearchMenu />}
        {show.chapters && chapters.length > 0 && <ChapterMenu chapters={chapters} />}
        {show.captions && <CaptionMenu />}
        {show.speed && <SpeedMenu />}
        {show.quality && <QualityMenu />}
        {show.pip && !audio && <PipButton />}
        {show.fullscreen && !audio && (
          <Button label={fullscreen ? labels.exitFullscreen : labels.fullscreen} onClick={onFullscreen}>
            {fullscreen ? <ExitFullscreenIcon /> : <FullscreenIcon />}
          </Button>
        )}
      </div>
    </div>
  );
}

function SearchMenu() {
  const { labels } = usePlayer();
  const available = usePlayerState((state) => state.captions.length > 0);
  if (!available) return null;
  return <Menu label={labels.search} icon={<SearchIcon />} wide>{(close) => <SearchPanel onClose={close} />}</Menu>;
}
