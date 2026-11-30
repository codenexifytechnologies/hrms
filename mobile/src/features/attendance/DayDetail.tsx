import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, Text, View } from 'react-native';
import { Button, T, useTone, type IconName, type Tone } from '@/components/ui';
import { Appear } from '@/features/leave/LeaveTiles';
import { formatTime, humanize, monthName } from '@/lib/format';
import type { AttendanceMonthDay } from '@/lib/queries';
import { attendanceTone } from '@/lib/tones';
import { fonts, radius, spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

const weekdaysLong = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const hours = (min: number) => (min > 0 ? `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, '0')}m` : '0h 00m');

function Chip({ icon, label, tone }: { icon: IconName; label: string; tone: Tone }) {
  const t = useTone(tone);
  return (
    <View style={[styles.chip, { backgroundColor: t.bg }]}>
      <Ionicons name={icon} size={13} color={t.fg} />
      <Text style={[styles.chipText, { color: t.fg }]}>{label}</Text>
    </View>
  );
}

/**
 * The tapped day: date badge and status in the day's colour, an in → out timeline with the hours worked between them,
 * late / overtime / corrected chips, and the way to ask for a correction.
 */
export function DayDetail({ day, worked, pending, canCorrect, onCorrect }: {
  day: AttendanceMonthDay; worked: number; pending: boolean; canCorrect: boolean; onCorrect: () => void;
}) {
  const { colors } = useTheme();
  const tone = useTone(attendanceTone[day.status] ?? 'neutral');
  const [y, m, d] = day.date.slice(0, 10).split('-').map(Number);
  const weekday = weekdaysLong[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  const hasTimes = !!day.firstIn || !!day.lastOut;

  return (
    <Appear index={0}>
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={[styles.wash, { backgroundColor: tone.bg }]} />
        <View style={styles.head}>
          <View style={[styles.badge, { backgroundColor: tone.fg }]}>
            <Text style={styles.badgeDay}>{d}</Text>
            <Text style={styles.badgeMonth}>{monthName(m, false).toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <T v="bodyStrong">{weekday}</T>
            <View style={[styles.status, { backgroundColor: tone.bg }]}>
              <View style={[styles.dot, { backgroundColor: tone.fg }]} />
              <Text style={[styles.statusText, { color: tone.fg }]}>{humanize(day.status)}</Text>
            </View>
          </View>
        </View>

        {/* In → worked → out */}
        <View style={styles.timeline}>
          <View style={styles.end}>
            <View style={[styles.endIcon, { backgroundColor: colors.successSoft }]}><Ionicons name="log-in-outline" size={16} color={colors.success} /></View>
            <T v="caption" muted>IN</T>
            <T v="bodyStrong" style={styles.mono}>{formatTime(day.firstIn)}</T>
          </View>
          <View style={styles.middle}>
            <View style={[styles.line, { backgroundColor: colors.border }]} />
            <View style={[styles.capsule, { backgroundColor: hasTimes ? colors.accent : colors.surfaceAlt }]}>
              <Ionicons name="time-outline" size={13} color={hasTimes ? colors.textOnAccent : colors.textMuted} />
              <Text style={[styles.capsuleText, { color: hasTimes ? colors.textOnAccent : colors.textMuted }]}>{hours(worked)}</Text>
            </View>
          </View>
          <View style={styles.end}>
            <View style={[styles.endIcon, { backgroundColor: colors.dangerSoft }]}><Ionicons name="log-out-outline" size={16} color={colors.danger} /></View>
            <T v="caption" muted>OUT</T>
            <T v="bodyStrong" style={styles.mono}>{formatTime(day.lastOut)}</T>
          </View>
        </View>

        {day.lateMinutes || day.overtimeMinutes || day.isRegularized ? (
          <View style={styles.chips}>
            {day.lateMinutes ? <Chip icon="alarm-outline" label={`${day.lateMinutes} min late`} tone="warning" /> : null}
            {day.overtimeMinutes ? <Chip icon="trending-up-outline" label={`${hours(day.overtimeMinutes)} overtime`} tone="success" /> : null}
            {day.isRegularized ? <Chip icon="checkmark-done-outline" label="Corrected" tone="info" /> : null}
          </View>
        ) : null}

        {pending ? (
          <View style={[styles.pending, { backgroundColor: colors.warningSoft }]}>
            <Ionicons name="hourglass-outline" size={16} color={colors.warning} />
            <T v="small" color={colors.warning} style={{ flex: 1, fontWeight: '700' }}>Your correction is waiting for approval</T>
          </View>
        ) : canCorrect ? (
          <View style={{ marginTop: spacing.md }}>
            <Button title="Request correction" kind="secondary" icon="create-outline" full onPress={onCorrect} />
          </View>
        ) : null}
      </View>
    </Appear>
  );
}

/** Shown before a day is tapped. */
export function DayHint() {
  const { colors } = useTheme();
  return (
    <View style={[styles.hint, { borderColor: colors.border }]}>
      <Ionicons name="finger-print-outline" size={20} color={colors.textMuted} />
      <T v="small" muted style={{ flex: 1 }}>Tap a day to see its in and out times, or to ask for a correction.</T>
    </View>
  );
}

/** Month totals as three equal tiles. */
export function MonthTotals({ worked, present, late }: { worked: number; present: number; late: number }) {
  const { colors } = useTheme();
  const tiles: { icon: IconName; label: string; value: string; tone: Tone }[] = [
    { icon: 'time-outline', label: 'Hours worked', value: hours(worked), tone: 'accent' },
    { icon: 'checkmark-circle-outline', label: 'Days present', value: Number.isInteger(present) ? String(present) : present.toFixed(1), tone: 'success' },
    { icon: 'alarm-outline', label: 'Late days', value: String(late), tone: 'warning' },
  ];
  return (
    <View style={styles.totals}>
      {tiles.map((t, i) => <Total key={t.label} {...t} index={i} border={colors.border} surface={colors.surface} />)}
    </View>
  );
}

function Total({ icon, label, value, tone, index, border, surface }: { icon: IconName; label: string; value: string; tone: Tone; index: number; border: string; surface: string }) {
  const t = useTone(tone);
  return (
    <View style={{ flex: 1 }}>
      <Appear index={index}>
        <View style={[styles.total, { borderColor: border, backgroundColor: surface }]}>
          <View style={[styles.totalIcon, { backgroundColor: t.bg }]}><Ionicons name={icon} size={18} color={t.fg} /></View>
          <Text style={[styles.totalValue, { color: t.fg }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
          <T v="caption" muted numberOfLines={1}>{label}</T>
        </View>
      </Appear>
    </View>
  );
}

/** Colour key under the calendar. */
export function Legend() {
  const items: { label: string; tone: Tone }[] = [
    { label: 'Present', tone: 'success' }, { label: 'Half day', tone: 'warning' }, { label: 'Absent', tone: 'danger' },
    { label: 'Leave', tone: 'info' }, { label: 'Holiday', tone: 'accent' },
  ];
  return <View style={styles.legend}>{items.map((i) => <LegendItem key={i.label} {...i} />)}</View>;
}
function LegendItem({ label, tone }: { label: string; tone: Tone }) {
  const t = useTone(tone);
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: t.fg }]} />
      <T v="caption" muted>{label}</T>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: spacing.md, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: spacing.md, overflow: 'hidden' },
  wash: { position: 'absolute', top: 0, left: 0, right: 0, height: 70 },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  badge: { width: 56, height: 60, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  badgeDay: { color: '#FFFFFF', fontFamily: fonts.display, fontSize: 24, lineHeight: 26 },
  badgeMonth: { color: 'rgba(255,255,255,0.85)', fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.pill, marginTop: 4 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { fontSize: 12, fontWeight: '800' },
  timeline: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.lg },
  end: { alignItems: 'center', width: 76, gap: 2 },
  endIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  mono: { fontVariant: ['tabular-nums'] },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', height: 40 },
  line: { position: 'absolute', left: 0, right: 0, height: 2, borderRadius: 1 },
  capsule: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill },
  capsuleText: { fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing.md },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: radius.pill },
  chipText: { fontSize: 12, fontWeight: '700' },
  pending: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md, padding: spacing.md, borderRadius: radius.md },
  hint: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderStyle: 'dashed' },
  totals: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  total: { alignItems: 'center', gap: 4, paddingVertical: spacing.md, paddingHorizontal: 6, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth },
  totalIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  totalValue: { fontFamily: fonts.display, fontSize: 18 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.md, marginTop: spacing.sm },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
});
