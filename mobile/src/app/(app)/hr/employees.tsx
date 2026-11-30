import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar, Card, CONTENT_MAX, Empty, ErrorView, Field, ListRow, LoadingCards, Pill, Segmented, T, type Tone } from '@/components/ui';
import { humanize } from '@/lib/format';
import { useDebounced } from '@/lib/hooks';
import { useHrEmployees } from '@/lib/queries';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

const statusTone: Record<string, Tone> = { Active: 'success', Probation: 'info', NoticePeriod: 'warning', Exited: 'neutral', Inactive: 'neutral' };

export default function Employees() {
  const { colors, columns } = useTheme();
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'' | 'Active' | 'Probation' | 'NoticePeriod'>('');
  const term = useDebounced(search.trim());
  const q = useHrEmployees(term, status);
  const rows = q.data?.pages.flatMap((p) => p.items) ?? [];
  const total = q.data?.pages[0]?.totalCount;
  const cols = Math.min(columns, 2);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <FlatList
        key={cols}
        data={rows}
        numColumns={cols}
        keyExtractor={(e) => String(e.id)}
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: insets.bottom + spacing.xl, width: '100%', maxWidth: CONTENT_MAX, alignSelf: 'center', gap: spacing.sm }}
        columnWrapperStyle={cols > 1 ? { gap: spacing.sm } : undefined}
        ListHeaderComponent={
          <View style={{ marginBottom: spacing.sm }}>
            <Field label="Search" value={search} onChangeText={setSearch} placeholder="Name, code or email" autoCorrect={false} autoCapitalize="none"
              right={<Ionicons name="search" size={18} color={colors.textMuted} />} />
            <Segmented value={status} onChange={setStatus}
              options={[{ value: '', label: 'Current' }, { value: 'Active', label: 'Active' }, { value: 'Probation', label: 'Probation' }, { value: 'NoticePeriod', label: 'Notice' }]} />
            {total != null ? <T v="small" muted style={{ marginTop: spacing.sm }}>{total} employee{total === 1 ? '' : 's'}</T> : null}
          </View>
        }
        renderItem={({ item: e }) => (
          <View style={{ flex: 1 }}>
            <Card padded={false}>
              <ListRow title={e.name} subtitle={[e.designation, e.department].filter(Boolean).join(' · ') || e.workEmail}
                left={<Avatar name={e.name} size={42} />} right={<Pill label={humanize(e.status)} tone={statusTone[e.status] ?? 'neutral'} />}
                onPress={() => router.push(`/hr/employee/${e.id}`)} last />
            </Card>
          </View>
        )}
        ListEmptyComponent={q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : <Empty icon="people-outline" title="No employees found" />}
        onEndReached={() => q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage()}
        onEndReachedThreshold={0.4}
        ListFooterComponent={q.isFetchingNextPage ? <ActivityIndicator color={colors.accent} style={{ marginVertical: spacing.lg }} /> : undefined}
        refreshing={q.isRefetching}
        onRefresh={() => q.refetch()}
      />
    </View>
  );
}
