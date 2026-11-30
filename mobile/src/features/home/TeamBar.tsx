import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import type { DaySummary } from '@/lib/types';
import { fonts, spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

const parts = (s: DaySummary) => [
  { label: 'In', value: s.present + s.halfDay - s.late, color: '#2FB67C' },
  { label: 'Late', value: s.late, color: '#F5B841' },
  { label: 'On leave', value: s.onLeave, color: '#5B8CFF' },
  { label: 'Absent', value: s.absent, color: '#F0716A' },
  { label: 'Not marked', value: s.notMarked, color: 'rgba(150,160,180,0.55)' },
].filter((p) => p.value > 0);

/**
 * Today's team in one line: a stacked bar of who is in, late, on leave, absent or not yet marked.
 * `dark` = drawn on the navy hero (admins without an employee record see it there).
 */
export function TeamBar({ summary, headcount, dark, onPress }: { summary: DaySummary; headcount: number | null; dark?: boolean; onPress?: () => void }) {
  const { colors } = useTheme();
  const segs = parts(summary);
  const total = Math.max(1, segs.reduce((a, p) => a + p.value, 0));
  const inCount = summary.present + summary.halfDay;
  const fg = dark ? '#FFFFFF' : colors.text;
  const muted = dark ? 'rgba(255,255,255,0.65)' : colors.textMuted;
  return (
    <Pressable onPress={onPress ?? (() => router.push('/hr/attendance'))} accessibilityRole="button"
      accessibilityLabel={`${inCount} of ${headcount ?? total} people in today`}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
        <Text style={{ fontFamily: fonts.display, fontSize: 40, color: fg, letterSpacing: -1 }}>{inCount}</Text>
        <Text style={{ fontSize: 16, color: muted }}>of {headcount ?? total} in today</Text>
      </View>
      <View style={{ flexDirection: 'row', height: 12, borderRadius: 6, overflow: 'hidden', marginTop: spacing.md, backgroundColor: dark ? 'rgba(255,255,255,0.1)' : colors.border, gap: 2 }}>
        {segs.map((p) => <View key={p.label} style={{ flex: p.value / total, backgroundColor: p.color }} />)}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.lg, rowGap: 6, marginTop: spacing.md }}>
        {segs.map((p) => (
          <View key={p.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: p.color }} />
            <Text style={{ fontSize: 13, color: muted }}>{p.label} <Text style={{ fontWeight: '700', color: fg }}>{p.value}</Text></Text>
          </View>
        ))}
        {segs.length === 0 ? <Text style={{ fontSize: 13, color: muted }}>No attendance recorded yet today</Text> : null}
      </View>
    </Pressable>
  );
}
