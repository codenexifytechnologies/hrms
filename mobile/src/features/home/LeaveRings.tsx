import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import type { LeaveBalance } from '@/lib/types';
import { fonts, spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

const SIZE = 68;
const STROKE = 7;

function Ring({ fraction, color, track, children }: { fraction: number; color: string; track: string; children: React.ReactNode }) {
  const r = (SIZE - STROKE) / 2;
  const c = 2 * Math.PI * r;
  return (
    <View style={{ width: SIZE, height: SIZE }}>
      <Svg width={SIZE} height={SIZE} style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={SIZE / 2} cy={SIZE / 2} r={r} stroke={track} strokeWidth={STROKE} fill="none" />
        {fraction > 0 ? (
          <Circle cx={SIZE / 2} cy={SIZE / 2} r={r} stroke={color} strokeWidth={STROKE} fill="none" strokeLinecap="round"
            strokeDasharray={`${c * Math.min(1, fraction)} ${c}`} />
        ) : null}
      </Svg>
      <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>{children}</View>
    </View>
  );
}

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

/** Each leave type as a ring: how much of this year's entitlement is still available. */
export function LeaveRings({ balances }: { balances: LeaveBalance[] }) {
  const { colors } = useTheme();
  const palette = [colors.accent, '#2FB67C', '#E0A030', '#8B5CF6', '#E05A8B'];
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.lg, paddingVertical: spacing.xs, paddingRight: spacing.lg }}>
      {balances.map((b, i) => {
        const total = Math.max(b.opening + b.accrued + b.adjusted, b.available + b.used + b.pending, 0);
        const fraction = total > 0 ? b.available / total : 0;
        return (
          <Pressable key={b.leaveTypeId} onPress={() => router.push('/leave')} accessibilityRole="button"
            accessibilityLabel={`${b.leaveType}: ${fmt(b.available)} days available${b.pending ? `, ${fmt(b.pending)} pending` : ''}`}
            style={{ alignItems: 'center', width: 84 }}>
            <Ring fraction={fraction} color={palette[i % palette.length]} track={colors.border}>
              <Text style={{ fontFamily: fonts.display, fontSize: 20, color: colors.text }}>{fmt(b.available)}</Text>
            </Ring>
            <Text style={{ marginTop: 6, fontSize: 13, fontWeight: '600', color: colors.text, textAlign: 'center' }} numberOfLines={2}>{b.leaveType}</Text>
            <Text style={{ fontSize: 12, color: colors.textMuted }}>{b.pending ? `${fmt(b.pending)} pending` : 'days left'}</Text>
          </Pressable>
        );
      })}
      <Pressable onPress={() => router.push('/leave-apply')} accessibilityRole="button" accessibilityLabel="Apply for leave" style={{ alignItems: 'center', width: 84 }}>
        <View style={{ width: SIZE, height: SIZE, borderRadius: SIZE / 2, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="add" size={28} color={colors.accent} />
        </View>
        <Text style={{ marginTop: 6, fontSize: 13, fontWeight: '700', color: colors.accent }}>Apply</Text>
      </Pressable>
    </ScrollView>
  );
}
