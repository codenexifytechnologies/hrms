import { Text, type StyleProp, type TextStyle } from 'react-native';
import { formatHms } from '@/lib/format';
import type { Today } from '@/lib/types';
import { liveSeconds, useNow } from './useLiveMinutes';

/** Time worked today as HH:mm:ss, ticking every second while clocked in (only this text re-renders). */
export function LiveWorked({ today, style }: { today?: Today; style?: StyleProp<TextStyle> }) {
  const now = useNow(today?.isClockedIn ? 1000 : 30_000);
  return (
    <Text style={[{ fontVariant: ['tabular-nums'] }, style]} accessibilityLabel={today ? `Worked ${formatHms(liveSeconds(today, now), true)}` : undefined}>
      {today ? formatHms(liveSeconds(today, now)) : '—'}
    </Text>
  );
}
