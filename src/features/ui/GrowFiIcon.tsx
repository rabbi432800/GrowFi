import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import brand from '../theme/brandColors.json';

export type GrowFiIconName = 'savings' | 'protected' | 'transfer' | 'loans' | 'shield' | 'pulse' | 'bloom'
  | 'home' | 'accounts' | 'entry' | 'activity' | 'reports';

type IconShapeProps = { name: GrowFiIconName; color: string; detailColor: string };

export function GrowFiIcon({ name, color, detailColor = brand.secondary, size = 24 }: {
  name: GrowFiIconName;
  color: string;
  detailColor?: string;
  size?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}>
      <IconShape name={name} color={color} detailColor={detailColor} />
    </Svg>
  );
}

function IconShape({ name, color, detailColor }: IconShapeProps) {
  const line = { fill: 'none', stroke: color, strokeWidth: 1.85, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  const detailLine = { ...line, stroke: detailColor, strokeWidth: 2.2 };

  switch (name) {
    case 'savings':
      return <>
        <Circle cx={12} cy={4} r={2.65} fill="#F8C14F" stroke="#B97819" strokeWidth={1.2} />
        <Path d="M7 7.5h10l-1 2c3.1 1.1 5 3.4 5 6.1 0 3-2.3 5.2-5 5.9v.7H8v-.7c-2.7-.7-5-2.9-5-5.9 0-2.7 1.9-5 5-6.1Z"
          {...line} strokeWidth={1.5} fill={color} fillOpacity={0.18} />
        <Path d="M9 10h6M3.5 14.5Q12 17 20.5 14.5M4 17.5Q12 20 20 17.5" {...line} strokeWidth={1.4} />
      </>;
    case 'protected':
      return <G>
        <Path d="M6.7 11V7a5.3 5.3 0 0 1 10.6 0v4" {...line} strokeWidth={2.5} />
        <Path d="M5 10h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2Zm7 3.5a1.7 1.7 0 0 0-.8 3.2v2.2h1.6v-2.2a1.7 1.7 0 0 0-.8-3.2Z" fill={color} fillRule="evenodd" />
      </G>;
    case 'transfer':
      return <Path d="M3 7h17m-5-5 5 5-5 5m6 5H4m5-5-5 5 5 5" {...line} strokeWidth={2.55} />;
    case 'loans':
      return <G fill={color}>
        <Circle cx={12} cy={6.6} r={5.1} />
        <Path d="M12 12.5c4.7 0 8.1 2.5 9.3 6.3.4 1.3-.3 2.2-1.6 2.2H4.3c-1.3 0-2-.9-1.6-2.2 1.2-3.8 4.6-6.3 9.3-6.3Z" />
      </G>;
    case 'shield':
      return <G>
        <Path d="M12 1.2c.4 0 .7.1 1 .3l7.5 3.7a2 2 0 0 1 1.1 1.8v4.2c0 5.4-3.4 9.2-8.7 11.4a2.5 2.5 0 0 1-1.8 0c-5.3-2.2-8.7-6-8.7-11.4V7a2 2 0 0 1 1.1-1.8L11 1.5c.3-.2.6-.3 1-.3Z" fill={color} />
        <Path d="m7.4 11.6 3.3 3.2 5.9-5.9" {...detailLine} />
      </G>;
    case 'pulse':
      return <G>
        <Path d="M12 22 3.2 13.4C-2.5 7.6 3.6-.8 9.2 2.5c1.1.6 2 1.4 2.8 2.6.9-1.2 1.7-2 2.8-2.6C20.4-.8 26.5 7.6 20.8 13.4L12 22Z" fill={color} />
        <Path d="M3.3 11.7h4l1.9-4.2 3.1 7.1 2.1-4.7 1.5 2h4.8" {...detailLine} strokeWidth={1.65} />
      </G>;
    case 'bloom':
      return <G fill={color}>
        <Path d="M12 13C5.1 13 1.2 8.6 1.2 3.5c6.4-.8 10.6 2.7 10.8 9.5Z" />
        <Path d="M12 10.8c.5-6 4.5-8.6 10.8-7.9-.1 5.5-4.4 9.2-10.8 7.9ZM12 18.4c3.3 0 5.8 1.6 7.4 3.6H4.6c1.6-2 4.1-3.6 7.4-3.6Z" />
        <Path d="M12 11v8" {...line} strokeWidth={2} />
      </G>;
    case 'home':
      return <Path d="M10.8 2a1.8 1.8 0 0 1 2.4 0l9.1 8.1a1.4 1.4 0 0 1-.9 2.5h-1.1V20a1.5 1.5 0 0 1-1.5 1.5h-4.6v-6h-4.4v6H5.2A1.5 1.5 0 0 1 3.7 20v-7.4H2.6a1.4 1.4 0 0 1-.9-2.5L10.8 2Z" fill={color} />;
    case 'accounts':
      return <G {...line}>
        <Path d="M3.5 7.7V6a2.5 2.5 0 0 1 2.5-2.5h11a2.5 2.5 0 0 1 2.5 2.5v1.5" />
        <Rect x={2.5} y={7.5} width={19} height={13} rx={3} />
        <Path d="M21.5 11.5h-5a2.5 2.5 0 0 0 0 5h5M17 14h.1" />
      </G>;
    case 'entry':
      return <G {...line}><Rect x={3} y={3} width={18} height={18} rx={4} /><Path d="M12 7.5v9m-4.5-4.5h9" /></G>;
    case 'activity':
      return <G {...line}><Circle cx={12} cy={12} r={9.1} /><Path d="M12 6.8v5.4h5.1" /></G>;
    case 'reports':
      return <G {...line} strokeWidth={1.6}>
        <Rect x={2.2} y={13.6} width={4} height={7.7} rx={1.4} />
        <Rect x={10} y={8} width={4} height={13.3} rx={1.4} />
        <Rect x={17.8} y={2.4} width={4} height={18.9} rx={1.4} />
      </G>;
  }
}
