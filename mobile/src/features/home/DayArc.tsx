import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import { day } from '@/theme/theme';

type Props = {
  /** Shift start/end as minutes after midnight. */
  startMin: number;
  endMin: number;
  /** Current time, minutes after midnight. */
  nowMin: number;
  workedMinutes: number;
  /** Hide the sun on holidays / days off. */
  showSun: boolean;
  children?: React.ReactNode;
};

/**
 * The workday as an arc across the sky: the track spans the shift, the amber part is time worked, the sun sits at the
 * current time. Children are laid out in the middle (worked time, status).
 */
export function DayArc({ startMin, endMin, nowMin, workedMinutes, showSun, children }: Props) {
  const [width, setWidth] = useState(0);
  const stroke = 10;
  const w = Math.min(width, 420);
  const r = w / 2 - stroke - 8;
  const cx = w / 2;
  const cy = r + stroke + 8;
  const h = cy + stroke;
  const length = Math.PI * r;
  const span = Math.max(1, endMin - startMin);
  const workedFraction = Math.min(1, workedMinutes / span);
  const nowFraction = Math.min(1, Math.max(0, (nowMin - startMin) / span));
  const angle = Math.PI - nowFraction * Math.PI;
  const sun = { x: cx + r * Math.cos(angle), y: cy - r * Math.sin(angle) };
  const arc = `M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`;

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ width: '100%', alignItems: 'center' }}
      accessible accessibilityRole="image"
      accessibilityLabel={`${Math.round(workedFraction * 100)} percent of today's shift worked`}>
      {w > 0 ? (
        <View style={{ width: w, height: h }}>
          <Svg width={w} height={h}>
            <Defs>
              <RadialGradient id="glow" cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor={day.sun} stopOpacity={0.55} />
                <Stop offset="1" stopColor={day.sun} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            {/* Dotted horizon, then the shift track and the worked part on top. */}
            <Path d={`M ${cx - r - 6} ${cy + stroke / 2} L ${cx + r + 6} ${cy + stroke / 2}`} stroke="rgba(255,255,255,0.18)" strokeWidth={1} strokeDasharray="2 5" />
            <Path d={arc} stroke="rgba(255,255,255,0.12)" strokeWidth={stroke} strokeLinecap="round" fill="none" />
            {workedFraction > 0 ? (
              <Path d={arc} stroke={day.sun} strokeWidth={stroke} strokeLinecap="round" fill="none" strokeDasharray={`${length * workedFraction} ${length}`} />
            ) : null}
            {showSun ? (
              <>
                <Circle cx={sun.x} cy={sun.y} r={26} fill="url(#glow)" />
                <Circle cx={sun.x} cy={sun.y} r={9} fill={day.sun} stroke={day.night} strokeWidth={3} />
              </>
            ) : null}
          </Svg>
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 4, alignItems: 'center' }}>{children}</View>
        </View>
      ) : null}
    </View>
  );
}

/** "09:30:00" → 570. */
export const toMinutes = (hms: string | null | undefined, fallback: number) => {
  if (!hms) return fallback;
  const [h, m] = hms.split(':').map(Number);
  return Number.isFinite(h) ? h * 60 + (m || 0) : fallback;
};
