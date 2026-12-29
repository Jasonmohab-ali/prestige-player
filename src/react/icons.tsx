import { icons, type IconDrawing, type IconName, type IconShape } from '../core/icon-shapes';

function Shape({ shape }: { shape: IconShape }) {
  if ('text' in shape) return <text x="12" y="15" textAnchor="middle" fontSize="7" fontWeight="700" fill="currentColor" stroke="none">{shape.text}</text>;
  const look = { ...(shape.solid && { fill: 'currentColor' }), ...(shape.width && { strokeWidth: shape.width }) };
  if ('d' in shape) return <path d={shape.d} {...look} />;
  if ('circle' in shape) return <circle cx={shape.circle[0]} cy={shape.circle[1]} r={shape.circle[2]} {...look} />;
  const [x, y, width, height] = shape.box;
  return <rect x={x} y={y} width={width} height={height} rx={shape.corner} {...look} />;
}

function Icon({ name }: { name: IconName }) {
  const { fill, shapes }: IconDrawing = icons[name];
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill={fill ? 'currentColor' : 'none'}
      stroke={fill ? 'none' : 'currentColor'} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      {shapes.map((shape, index) => <Shape key={index} shape={shape} />)}
    </svg>
  );
}

export const PlayIcon = () => <Icon name="play" />;
export const PauseIcon = () => <Icon name="pause" />;
export const ReplayIcon = () => <Icon name="replay" />;
export const RewindIcon = () => <Icon name="rewind" />;
export const ForwardIcon = () => <Icon name="forward" />;
export const VolumeIcon = () => <Icon name="volume" />;
export const MutedIcon = () => <Icon name="muted" />;
export const CaptionsIcon = () => <Icon name="captions" />;
export const ChaptersIcon = () => <Icon name="chapters" />;
export const SearchIcon = () => <Icon name="search" />;
export const QualityIcon = () => <Icon name="quality" />;
export const PipIcon = () => <Icon name="pip" />;
export const FullscreenIcon = () => <Icon name="fullscreen" />;
export const ExitFullscreenIcon = () => <Icon name="exitFullscreen" />;
export const FastIcon = () => <Icon name="fast" />;
export const BackwardIcon = () => <Icon name="backward" />;
export const CloseIcon = () => <Icon name="close" />;
export const GiftIcon = () => <Icon name="gift" />;
export const CheckIcon = () => <Icon name="check" />;
