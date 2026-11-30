import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Avatar, Button, Card, Empty, ErrorView, ListRow, LoadingCards, Pill, Row, Screen, T } from '@/components/ui';
import { addDays, duration, formatDate, formatTime, humanize, todayIso } from '@/lib/format';
import { useHrAttendance } from '@/lib/queries';
import { attendanceTone } from '@/lib/tones';
import type { AttendanceStatus } from '@/lib/types';
import { radius, spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

type Filter = 'all' | 'in' | 'late' | 'absent' | 'leave' | 'notMarked';
const filters: { value: Filter; label: string; match: (s: AttendanceStatus, late: number) => boolean }[] = [
  { value: 'all', label: 'Everyone', match: () => true },
  { value: 'in', label: 'Present', match: (s) => s === 'Present' || s === 'HalfDay' },
  { value: 'late', label: 'Late', match: (_, late) => late > 0 },
  { value: 'absent', label: 'Absent', match: (s) => s === 'Absent' },
  { value: 'leave', label: 'On leave', match: (s) => s === 'Leave' || s === 'HalfDayLeave' },
  { value: 'notMarked', label: 'Not marked', match: (s) => s === 'NotMarked' },
];

export default function HrAttendance() {
  const { colors } = useTheme();
  const [date, setDate] = useState(todayIso());
  const [filter, setFilter] = useState<Filter>('all');
  const q = useHrAttendance(date);
  const rows = useMemo(() => {
    const f = filters.find((x) => x.value === filter)!;
    return (q.data?.rows ?? []).filter((r) => f.match(r.status, r.lateMinutes));
  }, [q.data, filter]);
  const s = q.data?.summary;
  const counts: Record<Filter, number | undefined> = {
    all: q.data?.rows.length, in: s ? s.present + s.halfDay : undefined, late: s?.late, absent: s?.absent, leave: s?.onLeave, notMarked: s?.notMarked,
  };

  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Button title="" icon="chevron-back" kind="secondary" size="sm" accessibilityLabel="Previous day" onPress={() => setDate(addDays(date, -1))} />
        <View style={{ alignItems: 'center' }}>
          <T v="heading">{formatDate(date, { weekday: true })}</T>
          {date !== todayIso() ? <T v="small" onPress={() => setDate(todayIso())}>Back to today</T> : <T v="small" muted>Today</T>}
        </View>
        <Button title="" icon="chevron-forward" kind="secondary" size="sm" accessibilityLabel="Next day" disabled={date >= todayIso()} onPress={() => setDate(addDays(date, 1))} />
      </Row>
      <Row wrap gap={spacing.sm} style={{ marginVertical: spacing.lg }}>
        {filters.map((f) => {
          const on = f.value === filter;
          return (
            <Pressable key={f.value} onPress={() => setFilter(f.value)} accessibilityRole="button" accessibilityState={{ selected: on }}
              style={{ paddingHorizontal: spacing.md, paddingVertical: 7, borderRadius: radius.pill, borderWidth: 1, borderColor: on ? colors.accent : colors.border, backgroundColor: on ? colors.accentSoft : colors.surface }}>
              <T v="small" color={on ? colors.accent : colors.text} style={{ fontWeight: '600' }}>{f.label}{counts[f.value] != null ? ` · ${counts[f.value]}` : ''}</T>
            </Pressable>
          );
        })}
      </Row>
      {q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : rows.length === 0 ? (
        <Empty icon="people-outline" title="No one here" message="Nobody matches this filter for the day." />
      ) : (
        <Card padded={false}>
          {rows.map((r, i) => (
            <ListRow key={r.employeeId} title={r.name}
              subtitle={`${r.department ?? r.code}${r.firstIn ? ` · in ${formatTime(r.firstIn)}` : ''}${r.lastOut ? ` · out ${formatTime(r.lastOut)}` : ''}${r.workedMinutes ? ` · ${duration(r.workedMinutes)}` : ''}${r.lateMinutes ? ` · ${r.lateMinutes} min late` : ''}`}
              left={<Avatar name={r.name} size={38} />} right={<Pill label={humanize(r.status)} tone={attendanceTone[r.status]} />} last={i === rows.length - 1} />
          ))}
        </Card>
      )}
    </Screen>
  );
}
