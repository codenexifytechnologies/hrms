import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Card, ErrorView, Row, T, useTone } from '@/components/ui';
import { humanize, monthName } from '@/lib/format';
import { orgDate } from '@/lib/orgTime';
import { useAttendanceMonth, useMyRegularizations, type AttendanceMonthDay } from '@/lib/queries';
import { attendanceTone } from '@/lib/tones';
import type { Today } from '@/lib/types';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';
import { DayDetail, DayHint, hours, Legend, MonthTotals } from './DayDetail';
import { RegularizeSheet } from './RegularizeSheet';
import { liveMinutes, useNow } from './useLiveMinutes';

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/** 465 → "7:45" (hours:minutes, short enough for a calendar cell). */
const hm = (min: number) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`;

function Cell({ day, n, isToday, selected, worked, onPress }: {
  day?: AttendanceMonthDay; n: number; isToday: boolean; selected: boolean; worked: number; onPress: () => void;
}) {
  const { colors } = useTheme();
  const tone = useTone(day ? attendanceTone[day.status] ?? 'neutral' : 'neutral');
  const off = !day || day.status === 'WeeklyOff' || day.status === 'NotMarked';
  return (
    <Pressable onPress={onPress} disabled={!day} accessibilityRole="button" accessibilityState={{ selected }}
      accessibilityLabel={day ? `${n}, ${humanize(day.status)}${worked ? `, worked ${hours(worked)}` : ''}` : String(n)}
      style={styles.cellWrap}>
      <View style={[styles.cell, { backgroundColor: day && !off ? tone.bg : 'transparent', borderColor: selected ? colors.accent : isToday ? colors.text : 'transparent' }]}>
        <T v="small" style={{ fontWeight: isToday ? '800' : '600', color: day ? (off ? colors.textMuted : tone.fg) : colors.textMuted, opacity: day ? 1 : 0.5 }}>{n}</T>
        <T v="caption" style={{ fontVariant: ['tabular-nums'], color: off ? colors.textMuted : colors.text, fontSize: 10 }} numberOfLines={1}>
          {worked > 0 ? hm(worked) : day?.status === 'Absent' ? 'A' : day?.status === 'Holiday' ? 'H' : day?.status === 'Leave' || day?.status === 'HalfDayLeave' ? 'L' : ' '}
        </T>
      </View>
    </Pressable>
  );
}

/** My month at a glance: one cell per day coloured by status, with the hours worked; tap a day for its times. */
export function MonthCalendar({ today }: { today?: Today }) {
  const { colors } = useTheme();
  const now = useNow();
  const org = orgDate(now);
  const [ym, setYm] = useState({ y: org.getUTCFullYear(), m: org.getUTCMonth() + 1 });
  const [selected, setSelected] = useState<string | null>(null);
  const q = useAttendanceMonth(ym.y, ym.m);
  const mine = useMyRegularizations();
  const [correcting, setCorrecting] = useState<AttendanceMonthDay | null>(null);
  const pendingFor = (date: string) => (mine.data ?? []).some((r) => r.status === 'Pending' && r.date.slice(0, 10) === date.slice(0, 10));
  const isCurrent = ym.y === org.getUTCFullYear() && ym.m === org.getUTCMonth() + 1;

  const byDate = new Map((q.data?.days ?? []).map((d) => [d.date.slice(0, 10), d]));
  const todayIso = q.data?.today?.slice(0, 10) ?? today?.date;
  // Today's figure keeps running while clocked in.
  const workedOn = (d?: AttendanceMonthDay) => (!d ? 0 : d.date.slice(0, 10) === today?.date ? liveMinutes(today, now) : d.workedMinutes);

  const daysInMonth = new Date(Date.UTC(ym.y, ym.m, 0)).getUTCDate();
  const lead = (new Date(Date.UTC(ym.y, ym.m - 1, 1)).getUTCDay() + 6) % 7; // Monday first
  const iso = (n: number) => `${ym.y}-${String(ym.m).padStart(2, '0')}-${String(n).padStart(2, '0')}`;
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);

  const total = (q.data?.days ?? []).reduce((s, d) => s + workedOn(d), 0);
  // Corrections can go back 60 days (the server's limit).
  const oldest = (() => { const t = orgDate(now - 60 * 86_400_000); return t.toISOString().slice(0, 10); })();
  const sel = selected ? byDate.get(selected) : undefined;
  const move = (delta: number) => {
    const d = new Date(Date.UTC(ym.y, ym.m - 1 + delta, 1));
    setYm({ y: d.getUTCFullYear(), m: d.getUTCMonth() + 1 });
    setSelected(null);
  };

  return (
    <Card>
      <Row style={{ justifyContent: 'space-between' }}>
        <Pressable onPress={() => move(-1)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Previous month" style={styles.nav}>
          <Ionicons name="chevron-back" size={20} color={colors.text} />
        </Pressable>
        <View style={{ alignItems: 'center' }}>
          <T v="bodyStrong">{monthName(ym.m)} {ym.y}</T>
          {q.isFetching && !q.isLoading ? <ActivityIndicator size="small" color={colors.accent} /> : null}
        </View>
        <Pressable onPress={() => move(1)} disabled={isCurrent} hitSlop={10} accessibilityRole="button" accessibilityLabel="Next month"
          style={[styles.nav, isCurrent && { opacity: 0.3 }]}>
          <Ionicons name="chevron-forward" size={20} color={colors.text} />
        </Pressable>
      </Row>

      {q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : (
        <>
          <View style={[styles.grid, { marginTop: spacing.md }]}>
            {weekdays.map((w) => <View key={w} style={styles.cellWrap}><T v="caption" muted center>{w}</T></View>)}
          </View>
          {q.isLoading ? <ActivityIndicator color={colors.accent} style={{ marginVertical: spacing.xxl }} /> : (
            <View style={styles.grid}>
              {cells.map((n, i) => n === null ? <View key={`x${i}`} style={styles.cellWrap} /> : (
                <Cell key={n} n={n} day={byDate.get(iso(n))} isToday={iso(n) === todayIso} selected={selected === iso(n)} worked={workedOn(byDate.get(iso(n)))}
                  onPress={() => setSelected(selected === iso(n) ? null : iso(n))} />
              ))}
            </View>
          )}

          {q.data ? <Legend /> : null}

          {sel ? (
            <DayDetail key={sel.date} day={sel} worked={workedOn(sel)} pending={pendingFor(sel.date)}
              canCorrect={!!todayIso && sel.date.slice(0, 10) <= todayIso && sel.date.slice(0, 10) >= oldest} onCorrect={() => setCorrecting(sel)} />
          ) : q.data ? <DayHint /> : null}

          {q.data ? <MonthTotals worked={total} present={q.data.presentDays} late={q.data.lateDays} /> : null}
        </>
      )}
      {correcting ? <RegularizeSheet day={correcting} onClose={() => setCorrecting(null)} /> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  nav: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cellWrap: { width: `${100 / 7}%`, padding: 2 },
  cell: { aspectRatio: 1, borderRadius: 10, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', gap: 1 },
  detail: { marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth },
  totals: { marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth },
});
