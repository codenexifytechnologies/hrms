import Ionicons from '@expo/vector-icons/Ionicons';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { IconName } from '@/components/ui';
import { formatDate, money, monthName, todayIso } from '@/lib/format';
import { useHolidays, usePayslips, useTasks } from '@/lib/queries';
import { fonts, radius, spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

/** Each destination keeps its own hue everywhere it appears, so people learn it at a glance. */
const hues = {
  payslips: '#0E9F6E',
  holidays: '#D9901A',
  tasks: '#7C3AED',
  people: '#2563EB',
  wall: '#D6336C',
  employees: '#0F8A84',
} as const;
type Key = keyof typeof hues;

export type ShortcutFlags = { payslips: boolean; holidays: boolean; tasks: boolean; people: boolean; wall: boolean; employees: boolean; headcount?: number | null };

const meta: Record<Key, { icon: IconName; label: string; href: Href }> = {
  payslips: { icon: 'wallet', label: 'Payslips', href: '/payslips' },
  holidays: { icon: 'sunny', label: 'Holidays', href: '/holidays' },
  tasks: { icon: 'checkbox', label: 'Tasks', href: '/tasks' },
  people: { icon: 'people', label: 'People', href: '/people' },
  wall: { icon: 'chatbubbles', label: 'Wall', href: '/wall' },
  employees: { icon: 'id-card', label: 'Employees', href: '/hr/employees' },
};

/** Hex colour with alpha (for soft tints that work on light and dark backgrounds). */
const tint = (hex: string, alpha: number) => `${hex}${Math.round(alpha * 255).toString(16).padStart(2, '0')}`;

/** Live one-liners under each shortcut: what you'd go there to find out. */
function useHints(f: ShortcutFlags): Partial<Record<Key, string>> {
  const year = new Date().getFullYear();
  const payslips = usePayslips(f.payslips);
  const holidays = useHolidays(year, f.holidays);
  const tasks = useTasks(false, f.tasks);
  const today = todayIso();
  const latest = payslips.data?.[0];
  const next = holidays.data?.find((h) => h.date >= today && !h.isOptional);
  const open = tasks.data?.length;
  return {
    payslips: latest ? `${monthName(latest.month, false)}: ${money(latest.netPay)}` : payslips.isSuccess ? 'None yet' : undefined,
    holidays: next ? `${next.name}, ${formatDate(next.date, { year: false })}` : holidays.isSuccess ? 'No more this year' : undefined,
    tasks: open == null ? undefined : open === 0 ? 'All done' : `${open} to do`,
    // A fixed hint: loading a page of the directory on every Home visit just to count people isn't worth it.
    people: 'Find colleagues',
    wall: 'Share news',
    employees: f.headcount == null ? undefined : `${f.headcount} on the roll`,
  };
}

export function Shortcuts(flags: ShortcutFlags) {
  const { colors, scheme } = useTheme();
  const [width, setWidth] = useState(0);
  const hints = useHints(flags);
  const keys = (Object.keys(meta) as Key[]).filter((k) => flags[k]);
  if (keys.length === 0) return null;

  // Three per row reads well on a phone; four when there's room (tablet column) and enough items.
  const cols = width >= 520 && keys.length >= 4 ? 4 : Math.min(3, keys.length);
  const gap = spacing.md;
  const tileWidth = width > 0 ? Math.floor((width - gap * (cols - 1)) / cols) : undefined;
  const dark = scheme === 'dark';

  return (
    <View style={styles.grid} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {keys.map((k) => {
        const hue = hues[k];
        const m = meta[k];
        return (
          <Pressable
            key={k}
            onPress={() => router.push(m.href)}
            accessibilityRole="button"
            accessibilityLabel={`${m.label}${hints[k] ? `, ${hints[k]}` : ''}`}
            style={({ pressed }) => [
              styles.tile,
              { width: tileWidth ?? `${Math.floor(100 / cols) - 3}%`, backgroundColor: tint(hue, dark ? 0.16 : 0.09), borderColor: tint(hue, dark ? 0.32 : 0.18) },
              pressed && { transform: [{ scale: 0.97 }], backgroundColor: tint(hue, dark ? 0.24 : 0.15) },
            ]}
          >
            <View style={[styles.icon, { backgroundColor: hue, shadowColor: hue }]}>
              <Ionicons name={m.icon} size={20} color="#FFFFFF" />
            </View>
            <Text style={[styles.label, { color: colors.text }]} numberOfLines={1}>{m.label}</Text>
            <Text style={[styles.hint, { color: dark ? tint('#FFFFFF', 0.62) : tint(hue, 0.95) }]} numberOfLines={2}>{hints[k] ?? ' '}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  // flexGrow: full rows fit exactly; tiles in a shorter last row stretch to fill it instead of leaving a gap.
  tile: { borderRadius: radius.lg, borderWidth: 1, padding: spacing.md, paddingTop: spacing.md + 2, minHeight: 112, flexGrow: 1 },
  icon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', shadowOpacity: 0.35, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  label: { fontFamily: fonts.displaySemi, fontSize: 16, marginTop: spacing.md },
  hint: { fontSize: 12, fontWeight: '600', marginTop: 2 },
});
