import { View } from 'react-native';
import { Card, ErrorView, Grid, LoadingCards, Row, Screen, SectionTitle, Stat, T } from '@/components/ui';
import { ProgressBar } from '@/features/goals/GoalCard';
import { useAnalytics } from '@/lib/hrQueries';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

function Breakdown({ title, rows }: { title: string; rows: { label: string; count: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  if (!rows.length) return null;
  return (
    <>
      <SectionTitle>{title}</SectionTitle>
      <Card>
        {rows.map((r) => (
          <View key={r.label} style={{ marginBottom: spacing.sm }}>
            <Row style={{ justifyContent: 'space-between' }}><T v="small">{r.label}</T><T v="small" style={{ fontWeight: '700' }}>{r.count}</T></Row>
            <ProgressBar value={(r.count / max) * 100} />
          </View>
        ))}
      </Card>
    </>
  );
}

/** People analytics: headcount, joiners and leavers, attrition, attendance and the shape of the workforce. */
export default function Analytics() {
  const { colors } = useTheme();
  const q = useAnalytics();
  const a = q.data;
  const peak = Math.max(1, ...(a?.trend ?? []).map((t) => t.headcount));
  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      {q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !a ? null : (
        <View style={{ width: '100%', maxWidth: 900, alignSelf: 'center' }}>
          <Grid columns={3} min={2}>
            <Stat label="Headcount" value={a.headcount} icon="people-outline" tone="accent" />
            <Stat label="Joiners (12 mo)" value={a.joiners12M} icon="person-add-outline" tone="success" />
            <Stat label="Leavers (12 mo)" value={a.leavers12M} icon="exit-outline" tone="warning" />
            <Stat label="Attrition" value={`${a.attritionPercent.toFixed(1)}%`} icon="trending-down-outline" tone="danger" />
            <Stat label="Attendance (30 d)" value={a.attendanceRate30D != null ? `${a.attendanceRate30D.toFixed(0)}%` : '—'} icon="time-outline" tone="info" />
            <Stat label="Avg tenure" value={`${a.averageTenureYears.toFixed(1)} yrs`} icon="ribbon-outline" tone="neutral" />
          </Grid>
          {a.trend.length ? (
            <>
              <SectionTitle>Headcount by month</SectionTitle>
              <Card>
                <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 120, gap: 4 }} accessibilityLabel={`Headcount trend, latest ${a.trend[a.trend.length - 1].headcount}`}>
                  {a.trend.map((t) => (
                    <View key={t.label} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}>
                      <View style={{ width: '70%', height: `${Math.max(4, (t.headcount / peak) * 100)}%`, backgroundColor: colors.accent, borderRadius: 3 }} />
                    </View>
                  ))}
                </View>
                <Row style={{ justifyContent: 'space-between', marginTop: 4 }}>
                  <T v="caption" muted>{a.trend[0].label}</T><T v="caption" muted>{a.trend[a.trend.length - 1].label}</T>
                </Row>
              </Card>
            </>
          ) : null}
          <Breakdown title="By department" rows={a.byDepartment} />
          <Breakdown title="By tenure" rows={a.byTenure} />
          <Breakdown title="By age" rows={a.byAge} />
          <Breakdown title="By gender" rows={a.byGender} />
        </View>
      )}
    </Screen>
  );
}
