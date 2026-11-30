import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';
import { PageHeader } from '@/components/PageHeader';
import { Card, Empty, ErrorView, Row, Screen, SectionTitle, T } from '@/components/ui';
import { ClockCard } from '@/features/attendance/ClockCard';
import { MonthCalendar } from '@/features/attendance/MonthCalendar';
import { MyCorrections } from '@/features/attendance/MyCorrections';
import { formatTime } from '@/lib/format';
import { useMe, useToday } from '@/lib/queries';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

/** Attendance: clock in/out, the month calendar with hours worked per day, and today's punch timeline. */
export default function Time() {
  const { colors, sizeClass } = useTheme();
  const me = useMe();
  const today = useToday();
  const punches = today.data?.punches ?? [];

  const timeline = (
    <View>
      <SectionTitle>Today’s punches</SectionTitle>
      <Card>
        {punches.length === 0 ? (
          <Empty icon="finger-print-outline" title="No punches yet" message="Clock in when you start work." />
        ) : punches.map((p, i) => (
          <Row key={`${p.at}-${i}`} gap={spacing.md} align="flex-start">
            <View style={{ alignItems: 'center' }}>
              <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: p.direction === 'In' ? colors.successSoft : colors.dangerSoft }}>
                <Ionicons name={p.direction === 'In' ? 'log-in-outline' : 'log-out-outline'} size={16} color={p.direction === 'In' ? colors.success : colors.danger} />
              </View>
              {i < punches.length - 1 ? <View style={{ width: 2, height: 26, backgroundColor: colors.border }} /> : null}
            </View>
            <View style={{ paddingTop: 4 }}>
              <T v="bodyStrong">{p.direction === 'In' ? 'Clocked in' : 'Clocked out'}</T>
              <T v="small" muted style={{ fontVariant: ['tabular-nums'] }}>{formatTime(p.at)}</T>
            </View>
          </Row>
        ))}
      </Card>
    </View>
  );

  const calendar = (
    <View>
      <SectionTitle>Daily attendance</SectionTitle>
      <MonthCalendar today={today.data} />
      <MyCorrections />
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <PageHeader title="Attendance" subtitle={me.data?.employee?.name} />
      <Screen onRefresh={() => today.refetch()} refreshing={today.isRefetching}>
        {today.isError ? <ErrorView error={today.error} onRetry={() => today.refetch()} /> : sizeClass === 'compact' ? (
          <>
            <ClockCard today={today.data} loading={today.isLoading} features={me.data?.features ?? []} />
            {calendar}
            {timeline}
          </>
        ) : (
          <Row align="flex-start" gap={spacing.xl}>
            <View style={{ flex: 1 }}>
              <ClockCard today={today.data} loading={today.isLoading} features={me.data?.features ?? []} />
              {timeline}
            </View>
            <View style={{ flex: 1, marginTop: -spacing.xl }}>{calendar}</View>
          </Row>
        )}
      </Screen>
    </View>
  );
}
