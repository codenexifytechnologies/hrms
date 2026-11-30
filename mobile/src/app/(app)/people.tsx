import Ionicons from '@expo/vector-icons/Ionicons';
import * as Linking from 'expo-linking';
import { useState } from 'react';
import { ActivityIndicator, FlatList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar, Card, CONTENT_MAX, Empty, ErrorView, Field, ListRow, LoadingCards } from '@/components/ui';
import { useDebounced } from '@/lib/hooks';
import { useDirectory } from '@/lib/queries';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

export default function People() {
  const { colors, columns } = useTheme();
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState('');
  const term = useDebounced(search.trim());
  const q = useDirectory(term);
  const rows = q.data?.pages.flatMap((p) => p.items) ?? [];
  const cols = Math.min(columns, 2);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <FlatList
        key={cols}
        data={rows}
        numColumns={cols}
        keyExtractor={(r) => String(r.employeeId)}
        contentContainerStyle={{ padding: spacing.lg, paddingBottom: insets.bottom + spacing.xl, width: '100%', maxWidth: CONTENT_MAX, alignSelf: 'center', gap: spacing.sm }}
        columnWrapperStyle={cols > 1 ? { gap: spacing.sm } : undefined}
        ListHeaderComponent={
          <Field label="Search" value={search} onChangeText={setSearch} placeholder="Name, job title or department" autoCorrect={false} returnKeyType="search"
            right={<Ionicons name="search" size={18} color={colors.textMuted} />} />
        }
        renderItem={({ item: p }) => (
          <View style={{ flex: 1 }}>
            <Card padded={false}>
              <ListRow title={p.name} subtitle={[p.designation, p.department, p.branch].filter(Boolean).join(' · ') || p.workEmail}
                left={<Avatar name={p.name} size={42} />} onPress={() => Linking.openURL(`mailto:${p.workEmail}`)}
                right={<Ionicons name="mail-outline" size={18} color={colors.accent} />} chevron={false} last />
            </Card>
          </View>
        )}
        ListEmptyComponent={q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : <Empty icon="search" title="No one found" message="Try another name or department." />}
        onEndReached={() => q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage()}
        onEndReachedThreshold={0.4}
        ListFooterComponent={q.isFetchingNextPage ? <ActivityIndicator color={colors.accent} style={{ marginVertical: spacing.lg }} /> : undefined}
        refreshing={q.isRefetching}
        onRefresh={() => q.refetch()}
      />
    </View>
  );
}
