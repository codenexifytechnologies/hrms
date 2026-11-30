import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Avatar, Card, Empty, ErrorView, LoadingCards, Pill, Row, Screen, SectionTitle, Segmented, T } from '@/components/ui';
import { ProgressBar } from '@/features/goals/GoalCard';
import { formatDate, humanize } from '@/lib/format';
import { useHrOnboarding } from '@/lib/hrQueries';
import { statusTone } from '@/lib/tones';
import { spacing } from '@/theme/theme';

/** HR: new joiners' onboarding plans and progress. (Starting a plan and editing templates is on the website.) */
export default function HrOnboarding() {
  const [all, setAll] = useState(false);
  const q = useHrOnboarding(all);
  const d = q.data;
  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <View style={{ width: '100%', maxWidth: 760, alignSelf: 'center' }}>
        <View style={{ maxWidth: 360, marginBottom: spacing.md }}>
          <Segmented value={all ? 'all' : 'active'} onChange={(v) => setAll(v === 'all')} options={[{ value: 'active', label: 'In progress' }, { value: 'all', label: 'All' }]} />
        </View>
        {q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !d ? null : (
          <>
            {d.plans.length === 0 ? <Empty icon="person-add-outline" title="No onboarding plans" /> : (
              <View style={{ gap: spacing.sm }}>
                {d.plans.map((p) => (
                  <Card key={p.id} onPress={() => router.push({ pathname: '/hr/onboarding/[id]', params: { id: String(p.id) } })}>
                    <Row gap={spacing.md} align="flex-start">
                      <Avatar name={p.employeeName} size={40} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <T v="bodyStrong">{p.employeeName}</T>
                        <T v="small" muted>{p.templateName} · joined {formatDate(p.dateOfJoining)}</T>
                        <View style={{ marginTop: spacing.sm }}><ProgressBar value={p.total ? (p.done / p.total) * 100 : 0} /></View>
                        <T v="caption" muted style={{ marginTop: 4 }}>{p.done}/{p.total} tasks{p.overdue ? ` · ${p.overdue} overdue` : ''}</T>
                      </View>
                      <Pill label={humanize(p.status)} tone={p.overdue ? 'danger' : statusTone(p.status === 'InProgress' ? 'Open' : p.status)} />
                    </Row>
                  </Card>
                ))}
              </View>
            )}
            {d.candidates.length ? (
              <>
                <SectionTitle>Joiners without a plan · {d.candidates.length}</SectionTitle>
                <Card padded={false}>
                  {d.candidates.map((c, i) => (
                    <Row key={c.employeeId} gap={spacing.md} style={{ padding: spacing.md, borderBottomWidth: i === d.candidates.length - 1 ? 0 : 1, borderColor: '#0001' }}>
                      <Avatar name={c.name} size={32} />
                      <View style={{ flex: 1 }}><T v="bodyStrong">{c.name}</T><T v="caption" muted>{c.department ?? c.code} · joins {formatDate(c.dateOfJoining)}</T></View>
                    </Row>
                  ))}
                </Card>
                <T v="caption" muted style={{ marginTop: spacing.xs }}>Start their onboarding from the website.</T>
              </>
            ) : null}
          </>
        )}
      </View>
    </Screen>
  );
}
