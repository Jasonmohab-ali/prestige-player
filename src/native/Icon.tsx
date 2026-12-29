import type { ReactElement } from 'react';
import Svg, { Circle, Path, Rect, Text } from 'react-native-svg';
import { icons, type IconDrawing, type IconName, type IconShape } from '../core/icon-shapes';

function Shape({ shape, color }: { shape: IconShape; color: string }): ReactElement {
  if ('text' in shape) return <Text x={12} y={15} textAnchor="middle" fontSize={7} fontWeight="700" fill={color} stroke="none">{shape.text}</Text>;
  const look = { ...(shape.solid && { fill: color }), ...(shape.width && { strokeWidth: shape.width }) };
  if ('d' in shape) return <Path d={shape.d} {...look} />;
  if ('circle' in shape) return <Circle cx={shape.circle[0]} cy={shape.circle[1]} r={shape.circle[2]} {...look} />;
  const [x, y, width, height] = shape.box;
  return <Rect x={x} y={y} width={width} height={height} rx={shape.corner} {...look} />;
}

export function Icon({ name, size, color }: { name: IconName; size: number; color: string }): ReactElement {
  const { fill, shapes }: IconDrawing = icons[name];
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={fill ? color : 'none'} stroke={fill ? 'none' : color}
      strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      {shapes.map((shape, index) => <Shape key={index} shape={shape} color={color} />)}
    </Svg>
  );
}
