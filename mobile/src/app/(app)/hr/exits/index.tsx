import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, ScrollView, View } from 'react-native';
import { Chips } from '@/components/Choice';
import { Avatar, Card, Empty, ErrorView, LoadingCards, Pill, Row, T } from '@/components/ui';
import { formatDate, humanize } from '@/lib/format';
import { useExits } from '@/lib/hrQueries';
import { statusTone } from '@/lib/tones';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

const statuses = [{ value: 'Pending', label: 'Pending' }, { value: 'Approved', label: 'Serving notice' }, { value: 'Completed', label: 'Completed' }, { value: '', label: 'All' }];

/** Exits: resignations and terminations — approve, track the checklist, complete. */
export default function Exits() {
  const { colors } = useTheme();
  const [status, setStatus] = useState('Pending');
  const q = useExits(status);
  const rows = q.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <FlatList
      style={{ flex: 1, backgroundColor: colors.background }}
      data={rows}
      keyExtractor={(x) => String(x.id)}
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm, width: '100%', maxWidth: 760, alignSelf: 'center' }}
      ListHeaderComponent={<ScrollView horizontal showsHorizontalScrollIndicator={false}><Chips options={statuses} value={status} onChange={setStatus} /></ScrollView>}
      renderItem={({ item: x }) => (
        <Card onPress={() => router.push({ pathname: '/hr/exits/[id]', params: { id: String(x.id) } })}>
          <Row gap={spacing.md} align="flex-start">
            <Avatar name={x.employeeName} size={40} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <T v="bodyStrong">{x.employeeName}</T>
              <T v="small" muted>{humanize(x.type)}{x.byEmployee ? ' (by employee)' : ''} · last day {formatDate(x.lastWorkingDay)}</T>
              <T v="caption" muted>{x.department ?? x.employeeCode} · checklist {x.checklistDone}/{x.checklistTotal}</T>
            </View>
            <Pill label={x.status === 'Approved' ? 'Notice' : humanize(x.status)} tone={statusTone(x.status === 'Approved' ? 'Open' : x.status)} />
          </Row>
        </Card>
      )}
      ListEmptyComponent={q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : <Empty icon="exit-outline" title="No exits here" />}
      onEndReached={() => q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage()}
      onEndReachedThreshold={0.4}
      ListFooterComponent={q.isFetchingNextPage ? <ActivityIndicator color={colors.accent} style={{ marginVertical: spacing.lg }} /> : undefined}
      refreshing={q.isRefetching}
      onRefresh={() => q.refetch()}
    />
  );
}
