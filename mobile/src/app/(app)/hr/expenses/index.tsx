import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, View } from 'react-native';
import { Card, Empty, ErrorView, LoadingCards, Pill, Row, Segmented, T } from '@/components/ui';
import { formatDate, humanize, money, toIsoDate } from '@/lib/format';
import { useHrExpenses } from '@/lib/hrQueries';
import { statusTone } from '@/lib/tones';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

const tabs = [{ value: 'awaiting', label: 'To review' }, { value: 'topay', label: 'To pay' }, { value: 'paid', label: 'Paid' }, { value: 'closed', label: 'Closed' }];

/** Finance: everyone's expense claims — review, approve for payout, and mark paid. */
export default function HrExpenses() {
  const { colors } = useTheme();
  const [tab, setTab] = useState('awaiting');
  const q = useHrExpenses(tab);
  const rows = q.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <FlatList
      style={{ flex: 1, backgroundColor: colors.background }}
      data={rows}
      keyExtractor={(c) => String(c.id)}
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm, width: '100%', maxWidth: 760, alignSelf: 'center' }}
      ListHeaderComponent={<View style={{ marginBottom: spacing.md }}><Segmented value={tab} onChange={setTab} options={tabs} /></View>}
      renderItem={({ item: c }) => (
        <Card onPress={() => router.push({ pathname: '/hr/expenses/[id]', params: { id: String(c.id) } })}>
          <Row style={{ justifyContent: 'space-between' }} align="flex-start">
            <View style={{ flex: 1, minWidth: 0 }}>
              <T v="bodyStrong" numberOfLines={1}>{c.employeeName} · {c.title}</T>
              <T v="small" muted>{c.itemCount} item{c.itemCount === 1 ? '' : 's'} · {formatDate(toIsoDate(new Date(c.submittedAtUtc)))}{c.managerDecisionBy ? ` · manager ${c.managerDecisionBy}` : ''}</T>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 4 }}>
              <T v="bodyStrong">{money(c.total)}</T>
              <Pill label={c.status === 'ManagerApproved' ? 'Manager OK' : humanize(c.status)} tone={statusTone(c.status)} />
            </View>
          </Row>
        </Card>
      )}
      ListEmptyComponent={q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : <Empty icon="receipt-outline" title="Nothing here" />}
      onEndReached={() => q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage()}
      onEndReachedThreshold={0.4}
      ListFooterComponent={q.isFetchingNextPage ? <ActivityIndicator color={colors.accent} style={{ marginVertical: spacing.lg }} /> : undefined}
      refreshing={q.isRefetching}
      onRefresh={() => q.refetch()}
    />
  );
}
