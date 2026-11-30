import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Avatar, Empty, ErrorView, LoadingCards, Screen, T } from '@/components/ui';
import type { OrgNode } from '@/lib/hrTypes';
import { useOrgChart } from '@/lib/hrQueries';
import { radius, spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

const count = (n: OrgNode): number => n.reports.reduce((s, r) => s + 1 + count(r), 0);

function Node({ n, depth }: { n: OrgNode; depth: number }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(depth < 1);
  const team = count(n);
  return (
    <View style={{ marginLeft: depth ? spacing.lg : 0, borderLeftWidth: depth ? 1 : 0, borderColor: colors.border, paddingLeft: depth ? spacing.sm : 0 }}>
      <Pressable onPress={() => router.push({ pathname: '/hr/employee/[id]', params: { id: String(n.id) } })}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.sm, marginBottom: 4, borderRadius: radius.md, backgroundColor: pressed ? colors.surfaceAlt : colors.surface })}
        accessibilityRole="button" accessibilityLabel={`${n.name}${n.designation ? `, ${n.designation}` : ''}`}>
        <Avatar name={n.name} size={34} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T v="bodyStrong" numberOfLines={1}>{n.name}</T>
          <T v="caption" muted numberOfLines={1}>{[n.designation, n.department].filter(Boolean).join(' · ') || n.code}</T>
        </View>
        {n.reports.length ? (
          <Pressable onPress={() => setOpen((o) => !o)} hitSlop={10} accessibilityRole="button" accessibilityLabel={open ? 'Hide team' : `Show team of ${team}`}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: colors.accentSoft }}>
            <T v="caption" color={colors.accent}>{team}</T>
            <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={14} color={colors.accent} />
          </Pressable>
        ) : null}
      </Pressable>
      {open ? n.reports.map((r) => <Node key={r.id} n={r} depth={depth + 1} />) : null}
    </View>
  );
}

/** Who reports to whom; tap a person for their profile, tap the count to open their team. */
export default function OrgChart() {
  const q = useOrgChart();
  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <View style={{ width: '100%', maxWidth: 760, alignSelf: 'center' }}>
        {q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !(q.data ?? []).length ? <Empty icon="git-network-outline" title="No reporting lines yet" />
          : q.data!.map((n) => <Node key={n.id} n={n} depth={0} />)}
      </View>
    </Screen>
  );
}
