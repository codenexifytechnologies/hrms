import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, View } from 'react-native';
import { Button, Card, Pill, Row, Skeleton, T, type Tone } from '@/components/ui';
import { formatClock, formatDate, formatTime, humanize } from '@/lib/format';
import type { Today } from '@/lib/types';
import { spacing, type as typeScale } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';
import { LiveClock } from './LiveClock';
import { LiveWorked } from './LiveWorked';
import { useClock } from './useClock';

const statusTone: Record<string, Tone> = {
  Present: 'success', HalfDay: 'warning', Absent: 'danger', Leave: 'info', HalfDayLeave: 'info', Holiday: 'accent', WeeklyOff: 'neutral', NotMarked: 'neutral',
};

export function ClockCard({ today, loading, features, compact }: { today?: Today; loading?: boolean; features: string[]; compact?: boolean }) {
  const { colors } = useTheme();
  const clock = useClock(features);

  if (loading || !today) {
    return <Card><Skeleton width="40%" /><View style={{ height: 14 }} /><Skeleton height={48} /></Card>;
  }
  const first = today.punches.find((p) => p.direction === 'In');
  const last = [...today.punches].reverse().find((p) => p.direction === 'Out');
  const label = clock.step === 'locating' ? 'Getting location…' : clock.step === 'camera' ? 'Taking selfie…' : today.isClockedIn ? 'Clock out' : 'Clock in';

  return (
    <Card style={{ overflow: 'hidden' }}>
      <View style={[styles.glow, { backgroundColor: today.isClockedIn ? colors.successSoft : colors.accentSoft }]} />
      <Row style={{ justifyContent: 'space-between' }} align="flex-start">
        <View style={{ flex: 1 }}>
          <T v="caption" muted>{formatDate(today.date, { weekday: true }).toUpperCase()}</T>
          <LiveWorked today={today} style={[typeScale.display,{ color: colors.text, marginTop: 2 }]} />
          <T v="small" muted>
            {today.holidayName ? `Holiday: ${today.holidayName}` : today.shiftName ? `${today.shiftName} · ${formatClock(today.shiftStart)} – ${formatClock(today.shiftEnd)}` : today.isWorkingDay ? 'Working day' : 'Day off'}
          </T>
        </View>
        <Pill label={today.isClockedIn ? 'Working' : humanize(today.status)} tone={today.isClockedIn ? 'success' : statusTone[today.status] ?? 'neutral'}
          icon={today.isClockedIn ? 'radio-button-on' : undefined} />
      </Row>
      {!compact ? (
        <View style={[styles.times, { borderColor: colors.border }]}>
          <View style={styles.timeCell}>
            <T v="caption" muted>CLOCK IN</T>
            <T v="bodyStrong" style={styles.mono}>{formatTime(first?.at)}</T>
          </View>
          <View style={styles.timeCell}>
            <T v="caption" muted>CLOCK OUT</T>
            <T v="bodyStrong" style={styles.mono}>{today.isClockedIn ? '—' : formatTime(last?.at)}</T>
          </View>
          <View style={styles.timeCell}>
            <T v="caption" muted>CURRENT TIME</T>
            <LiveClock style={[styles.mono, styles.now, { color: colors.accent }]} />
          </View>
        </View>
      ) : null}
      <View style={{ marginTop: spacing.lg }}>
        <Button
          title={label} size="lg" full loading={clock.step === 'sending'} disabled={clock.busy}
          kind={today.isClockedIn ? 'secondary' : 'primary'} icon={today.isClockedIn ? 'log-out-outline' : 'finger-print'}
          onPress={clock.run}
        />
      </View>
      {features.includes('GPS_ATTENDANCE') ? (
        <Row gap={6} style={{ marginTop: spacing.sm, justifyContent: 'center' }}>
          <Ionicons name="location-outline" size={13} color={colors.textMuted} />
          <T v="caption" muted>Your location is recorded with each punch</T>
        </Row>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  glow: { position: 'absolute', top: -60, right: -60, width: 180, height: 180, borderRadius: 90, opacity: 0.9 },
  times: { flexDirection: 'row', marginTop: spacing.lg, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, gap: spacing.sm },
  timeCell: { flex: 1, minWidth: 0 },
  mono: { fontVariant: ['tabular-nums'], marginTop: 2 },
  now: { fontSize: 16, fontWeight: '700' },
});
