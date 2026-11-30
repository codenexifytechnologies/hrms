import { router } from 'expo-router';
import { View } from 'react-native';
import { Card, Empty, ErrorView, LoadingCards, Pill, Row, Screen, T } from '@/components/ui';
import { formatDate, humanize, money } from '@/lib/format';
import { useCompensation } from '@/lib/managerQueries';
import { statusTone } from '@/lib/tones';
import { spacing } from '@/theme/theme';

/** Salary-revision cycles where I propose raises for my team. */
export default function Compensation() {
  const q = useCompensation();
  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      {q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !(q.data ?? []).length ? (
        <Empty icon="cash-outline" title="Nothing to plan" message="When HR opens a salary-revision cycle, propose raises for your team here." />
      ) : (
        <View style={{ gap: spacing.sm, width: '100%', maxWidth: 760, alignSelf: 'center' }}>
          {q.data!.map((c) => (
            <Card key={c.id} onPress={() => router.push({ pathname: '/compensation/[id]', params: { id: String(c.id) } })}>
              <Row style={{ justifyContent: 'space-between' }} align="flex-start">
                <View style={{ flex: 1 }}>
                  <T v="bodyStrong">{c.name}</T>
                  <T v="small" muted>{c.people} people · effective {formatDate(c.effectiveOn)}</T>
                  <T v="caption" muted>Planned {money(c.planned)} of {money(c.budget)} budget</T>
                </View>
                <Pill label={humanize(c.status)} tone={statusTone(c.status === 'Planning' ? 'Open' : c.status)} />
              </Row>
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}
