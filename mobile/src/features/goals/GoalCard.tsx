import { router } from 'expo-router';
import { View } from 'react-native';
import { Card, Pill, Row, T } from '@/components/ui';
import { formatDate, humanize } from '@/lib/format';
import type { GoalRow } from '@/lib/selfServiceTypes';
import { statusTone } from '@/lib/tones';
import { radius, spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

export function ProgressBar({ value, tone }: { value: number; tone?: string }) {
  const { colors } = useTheme();
  const v = Math.max(0, Math.min(100, value));
  return (
    <View style={{ height: 8, borderRadius: radius.pill, backgroundColor: colors.surfaceAlt, overflow: 'hidden' }} accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(v) }}>
      <View style={{ width: `${v}%`, height: '100%', backgroundColor: tone ?? colors.accent, borderRadius: radius.pill }} />
    </View>
  );
}

export function GoalCard({ g, showOwner }: { g: GoalRow; showOwner?: boolean }) {
  const { colors } = useTheme();
  return (
    <Card onPress={() => router.push({ pathname: '/goals/[id]', params: { id: String(g.id) } })}>
      <Row style={{ justifyContent: 'space-between' }} align="flex-start">
        <View style={{ flex: 1, minWidth: 0 }}>
          <T v="bodyStrong" numberOfLines={2}>{g.title}</T>
          <T v="caption" muted numberOfLines={1}>
            {[g.level === 'Individual' ? (showOwner ? g.ownerName : null) : g.level === 'Department' ? g.departmentName ?? 'Department' : 'Company', `due ${formatDate(g.dueOn)}`,
              g.keyResults ? `${g.keyResults} key result${g.keyResults === 1 ? '' : 's'}` : null, g.parentTitle ? `supports “${g.parentTitle}”` : null].filter(Boolean).join(' · ')}
          </T>
        </View>
        <Pill label={humanize(g.status)} tone={statusTone(g.status)} />
      </Row>
      <Row gap={spacing.sm} style={{ marginTop: spacing.sm }}>
        <View style={{ flex: 1 }}><ProgressBar value={g.progress} tone={g.status === 'AtRisk' ? colors.warning : g.status === 'OffTrack' ? colors.danger : undefined} /></View>
        <T v="small" style={{ fontWeight: '700', width: 44, textAlign: 'right' }}>{Math.round(g.progress)}%</T>
      </Row>
    </Card>
  );
}
