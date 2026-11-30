import { useState } from 'react';
import { ActivityIndicator, FlatList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CONTENT_MAX, Empty, ErrorView, LoadingCards, Segmented } from '@/components/ui';
import { LeaveDecisionCard, useDecision } from '@/features/approvals/Decision';
import { useHrLeave } from '@/lib/queries';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

type Status = 'Pending' | 'Approved' | 'Rejected' | 'all';

export default function HrLeave() {
  const { colors, columns } = useTheme();
  const insets = useSafeAreaInsets();
  const [status, setStatus] = useState<Status>('Pending');
  const q = useHrLeave(status);
  const decision = useDecision();
  const rows = q.data?.pages.flatMap((p) => p.items) ?? [];
  const cols = Math.min(columns, 3);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <FlatList
        key={cols}
        data={rows}
        numColumns={cols}
        keyExtractor={(l) => String(l.id)}
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: insets.bottom + spacing.xl, width: '100%', maxWidth: CONTENT_MAX, alignSelf: 'center', gap: spacing.md }}
        columnWrapperStyle={cols > 1 ? { gap: spacing.md, alignItems: 'flex-start' } : undefined}
        ListHeaderComponent={
          <Segmented value={status} onChange={setStatus}
            options={[{ value: 'Pending', label: 'Pending' }, { value: 'Approved', label: 'Approved' }, { value: 'Rejected', label: 'Rejected' }, { value: 'all', label: 'All' }]} />
        }
        renderItem={({ item }) => <View style={{ flex: 1 }}><LeaveDecisionCard l={item} decision={decision} /></View>}
        ListEmptyComponent={q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} />
          : <Empty icon="calendar-outline" title={status === 'Pending' ? 'Nothing pending' : 'No requests'} message={status === 'Pending' ? 'Every leave request has been decided.' : undefined} />}
        onEndReached={() => q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage()}
        onEndReachedThreshold={0.4}
        ListFooterComponent={q.isFetchingNextPage ? <ActivityIndicator color={colors.accent} style={{ marginVertical: spacing.lg }} /> : undefined}
        refreshing={q.isRefetching}
        onRefresh={() => q.refetch()}
      />
    </View>
  );
}
