import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import type { IconName } from '@/components/ui';
import type { LeaveBalance } from '@/lib/types';
import { fonts, radius, spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

/** Colour and icon per leave type (by its code, falling back to its position). */
const palette = ['#2563FF', '#2FB67C', '#E0A030', '#8B5CF6', '#E05A8B', '#0EA5B7'];
function look(b: LeaveBalance, i: number): { color: string; icon: IconName } {
  const code = `${b.code} ${b.leaveType}`.toUpperCase();
  if (/SICK|\bSL\b|MEDICAL/.test(code)) return { color: '#E05A8B', icon: 'medkit-outline' };
  if (/CASUAL|\bCL\b/.test(code)) return { color: '#2563FF', icon: 'cafe-outline' };
  if (/EARN|PRIVILEGE|\bEL\b|\bPL\b|ANNUAL/.test(code)) return { color: '#2FB67C', icon: 'sunny-outline' };
  if (/MATERN|PATERN|PARENT/.test(code)) return { color: '#8B5CF6', icon: 'heart-outline' };
  if (/COMP|OFF/.test(code)) return { color: '#0EA5B7', icon: 'swap-horizontal-outline' };
  if (!b.isPaid || /UNPAID|LWP|LOP/.test(code)) return { color: '#E0A030', icon: 'wallet-outline' };
  return { color: palette[i % palette.length], icon: 'calendar-outline' };
}

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
const reduceMotion = () => AccessibilityInfo.isReduceMotionEnabled().catch(() => false);
const native = Platform.OS !== 'web';

/** 0 → 1 once, after `delay` ms (instantly with "reduce motion"). */
function useProgress(delay: number, duration: number) {
  const [v] = useState(() => new Animated.Value(0));
  const [n, setN] = useState(0);
  useEffect(() => {
    let cancelled = false;
    const id = v.addListener(({ value }) => setN(value));
    void reduceMotion().then((reduced) => {
      if (cancelled) return;
      if (reduced) v.setValue(1);
      else Animated.timing(v, { toValue: 1, duration, delay, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    });
    return () => { cancelled = true; v.removeListener(id); };
  }, [v, delay, duration]);
  return n;
}

/** Fades and lifts a block into place, one after another by `index`. */
export function Appear({ index, children }: { index: number; children: ReactNode }) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    let cancelled = false;
    void reduceMotion().then((reduced) => {
      if (cancelled) return;
      if (reduced) v.setValue(1);
      else Animated.timing(v, { toValue: 1, duration: 420, delay: Math.min(index, 8) * 70, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
    });
    return () => { cancelled = true; };
  }, [v, index]);
  return (
    <Animated.View style={{
      opacity: v,
      transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }, { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }],
    }}>
      {children}
    </Animated.View>
  );
}

const RING = 76;
const STROKE = 8;

/**
 * One leave type as an equal-sized tile: a ring that fills to the share still available and a number that counts up,
 * then the name and the same footer on every tile (used · pending), so all tiles line up.
 */
function BalanceTile({ b, index }: { b: LeaveBalance; index: number }) {
  const { colors, scheme } = useTheme();
  const { color, icon } = look(b, index);
  const total = Math.max(b.opening + b.accrued + b.adjusted, b.available + b.used + b.pending, 0);
  const fraction = total > 0 ? Math.max(0, Math.min(1, b.available / total)) : 0;
  const p = useProgress(150 + Math.min(index, 8) * 70, 900);
  const r = (RING - STROKE) / 2;
  const c = 2 * Math.PI * r;
  const shown = b.available * p;

  return (
    <Appear index={index}>
      <Pressable onPress={() => router.push('/leave-apply')} accessibilityRole="button"
        accessibilityLabel={`${b.leaveType}: ${fmt(b.available)} days available, ${fmt(b.used)} used, ${fmt(b.pending)} pending. Apply`}
        style={({ pressed }) => [styles.tile, {
          backgroundColor: colors.surface, borderColor: colors.border, shadowColor: colors.shadow,
        }, pressed && { transform: [{ scale: 0.97 }], opacity: 0.9 }]}>
        {/* Soft colour wash in the top corner. */}
        <View style={[styles.wash, { backgroundColor: color, opacity: scheme === 'dark' ? 0.16 : 0.1 }]} />
        <View style={styles.head}>
          <View style={[styles.icon, { backgroundColor: `${color}22` }]}><Ionicons name={icon} size={16} color={color} /></View>
          <View style={[styles.tag, { borderColor: b.isPaid ? `${color}55` : colors.border }]}>
            <Text style={[styles.tagText, { color: b.isPaid ? color : colors.textMuted }]}>{b.isPaid ? 'PAID' : 'UNPAID'}</Text>
          </View>
        </View>
        <View style={styles.ringWrap}>
          <Svg width={RING} height={RING} style={{ transform: [{ rotate: '-90deg' }] }}>
            <Circle cx={RING / 2} cy={RING / 2} r={r} stroke={colors.border} strokeWidth={STROKE} fill="none" />
            {fraction > 0 ? (
              <Circle cx={RING / 2} cy={RING / 2} r={r} stroke={color} strokeWidth={STROKE} fill="none" strokeLinecap="round"
                strokeDasharray={`${c * fraction * p} ${c}`} />
            ) : null}
          </Svg>
          <View style={[StyleSheet.absoluteFill, styles.center]}>
            <Text style={[styles.count, { color: colors.text }]}>{Number.isInteger(b.available) ? Math.round(shown) : shown.toFixed(1)}</Text>
            <Text style={[styles.unit, { color: colors.textMuted }]}>days left</Text>
          </View>
        </View>
        <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>{b.leaveType}</Text>
        <View style={[styles.foot, { borderTopColor: colors.border }]}>
          <Text style={[styles.footText, { color: colors.textMuted }]}><Text style={{ fontWeight: '800', color: colors.text }}>{fmt(b.used)}</Text> used</Text>
          <Text style={[styles.footText, { color: b.pending ? '#E0A030' : colors.textMuted }]}><Text style={{ fontWeight: '800' }}>{fmt(b.pending)}</Text> pending</Text>
        </View>
      </Pressable>
    </Appear>
  );
}

/** All leave balances as identical tiles, two per row on phones (more on tablets). */
export function BalanceTiles({ balances, columns }: { balances: LeaveBalance[]; columns: number }) {
  const [width, setWidth] = useState(0);
  const gap = spacing.sm;
  const w = width > 0 ? Math.floor((width - gap * (columns - 1)) / columns) : undefined;
  return (
    <View style={styles.grid} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {balances.map((b, i) => (
        <View key={b.leaveTypeId} style={{ width: w ?? `${Math.floor(100 / columns) - 2}%` }}><BalanceTile b={b} index={i} /></View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: {
    height: 204, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, padding: spacing.md, overflow: 'hidden', alignItems: 'center',
    shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2,
  },
  wash: { position: 'absolute', top: -50, right: -50, width: 130, height: 130, borderRadius: 65 },
  head: { alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  icon: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  tag: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 7, paddingVertical: 1 },
  tagText: { fontSize: 9, fontWeight: '800', letterSpacing: 0.6 },
  ringWrap: { width: RING, height: RING, marginTop: 4 },
  center: { alignItems: 'center', justifyContent: 'center' },
  count: { fontFamily: fonts.display, fontSize: 22, lineHeight: 26 },
  unit: { fontSize: 9, fontWeight: '700', marginTop: -2 },
  name: { fontSize: 14, fontWeight: '800', marginTop: spacing.sm, alignSelf: 'stretch', textAlign: 'center' },
  foot: { alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'space-between', marginTop: 'auto', paddingTop: 6, borderTopWidth: StyleSheet.hairlineWidth },
  footText: { fontSize: 11 },
});
