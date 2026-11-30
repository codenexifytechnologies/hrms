import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Button, Empty, ErrorView, LoadingCards, Row, Screen, Segmented, T } from '@/components/ui';
import { GoalCard } from '@/features/goals/GoalCard';
import { useGoals } from '@/lib/selfServiceQueries';
import { spacing } from '@/theme/theme';

type Tab = 'mine' | 'team' | 'company' | 'all';
const currentFy = () => { const d = new Date(); return d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1; };

/** Goals & OKRs: mine, my team's (managers), company and department goals, and everyone's (HR). Financial year April–March. */
export default function Goals() {
  const [tab, setTab] = useState<Tab>('mine');
  const [fy, setFy] = useState(currentFy());
  const q = useGoals(tab, fy);
  const d = q.data;
  const tabs = [
    ...(d?.hasEmployee !== false ? [{ value: 'mine' as Tab, label: 'Mine' }] : []),
    ...(d?.hasTeam || d?.isHr ? [{ value: 'team' as Tab, label: 'My team' }] : []),
    { value: 'company' as Tab, label: 'Company' },
    ...(d?.isHr ? [{ value: 'all' as Tab, label: 'Everyone' }] : []),
  ];

  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}
      footer={<Button title="New goal" icon="add" size="lg" full onPress={() => router.push('/goals/edit')} />}>
      <View style={{ width: '100%', maxWidth: 760, alignSelf: 'center' }}>
        <Row style={{ justifyContent: 'space-between', marginBottom: spacing.md }}>
          <Button title="" kind="ghost" size="sm" icon="chevron-back" accessibilityLabel="Previous year" onPress={() => setFy(fy - 1)} />
          <T v="heading">FY {fy}-{String(fy + 1).slice(2)}</T>
          <Button title="" kind="ghost" size="sm" icon="chevron-forward" accessibilityLabel="Next year" onPress={() => setFy(fy + 1)} />
        </Row>
        {tabs.length > 1 ? <View style={{ marginBottom: spacing.lg }}><Segmented value={d?.tab ?? tab} onChange={setTab} options={tabs} /></View> : null}
        {q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : (d?.goals ?? []).length === 0 ? (
          <Empty icon="flag-outline" title="No goals here yet" message={tab === 'mine' ? 'Set a goal and track it with measurable key results.' : 'Goals appear here once they’re set.'} />
        ) : <View style={{ gap: spacing.sm }}>{d!.goals.map((g) => <GoalCard key={g.id} g={g} showOwner={tab !== 'mine'} />)}</View>}
      </View>
    </Screen>
  );
}
