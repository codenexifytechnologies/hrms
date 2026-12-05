import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, TextInput, View } from 'react-native';
import { Chips } from '@/components/Choice';
import { Card, Empty, ErrorView, LoadingCards, Pill, Row, T, noAutofill } from '@/components/ui';
import { useDebounced } from '@/lib/hooks';
import { humanize } from '@/lib/format';
import { useHrAssets } from '@/lib/hrQueries';
import { radius, spacing, type as typeScale } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

const statuses = [{ value: '', label: 'All' }, { value: 'Available', label: 'Available' }, { value: 'Assigned', label: 'Assigned' }, { value: 'UnderRepair', label: 'Repair' }];
const tone = { Available: 'success', Assigned: 'accent', UnderRepair: 'warning', Retired: 'neutral', Lost: 'danger' } as const;

/** Asset register: search by tag, name, serial or person; open one to assign or take it back. */
export default function HrAssets() {
  const { colors } = useTheme();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const q = useHrAssets(useDebounced(search, 300), status);
  const rows = q.data?.pages.flatMap((p) => p.page.items) ?? [];
  return (
    <FlatList
      style={{ flex: 1, backgroundColor: colors.background }}
      data={rows}
      keyExtractor={(a) => String(a.id)}
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm, width: '100%', maxWidth: 760, alignSelf: 'center' }}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: radius.md, paddingHorizontal: spacing.md, marginBottom: spacing.md }}>
            <Ionicons name="search" size={16} color={colors.textMuted} />
            <TextInput {...noAutofill} value={search} onChangeText={setSearch} placeholder="Tag, name, serial or person" placeholderTextColor={colors.textMuted}
              style={[typeScale.body, { flex: 1, color: colors.text, paddingVertical: 10 }]} autoCorrect={false} accessibilityLabel="Search assets" />
          </View>
          <Chips options={statuses} value={status} onChange={setStatus} />
        </View>
      }
      renderItem={({ item: a }) => (
        <Card onPress={() => router.push({ pathname: '/hr/assets/[id]', params: { id: String(a.id) } })}>
          <Row style={{ justifyContent: 'space-between' }} align="flex-start">
            <View style={{ flex: 1, minWidth: 0 }}>
              <T v="bodyStrong" numberOfLines={1}>{a.name}</T>
              <T v="small" muted numberOfLines={1}>{[a.assetTag, a.category, a.serialNumber].filter(Boolean).join(' · ')}</T>
              {a.employeeName ? <T v="caption" muted>With {a.employeeName}{a.acknowledged ? '' : ' · receipt not confirmed'}</T> : null}
            </View>
            <Pill label={humanize(a.status)} tone={tone[a.status]} />
          </Row>
        </Card>
      )}
      ListEmptyComponent={q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : <Empty icon="laptop-outline" title="No assets found" />}
      onEndReached={() => q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage()}
      onEndReachedThreshold={0.4}
      ListFooterComponent={q.isFetchingNextPage ? <ActivityIndicator color={colors.accent} style={{ marginVertical: spacing.lg }} /> : undefined}
      refreshing={q.isRefetching}
      onRefresh={() => q.refetch()}
    />
  );
}
