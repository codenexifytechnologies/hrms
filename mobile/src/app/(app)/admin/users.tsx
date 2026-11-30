import { useState } from 'react';
import { ActivityIndicator, FlatList, View } from 'react-native';
import { Avatar, Card, Empty, ErrorView, Field, LoadingCards, Pill, Row, T } from '@/components/ui';
import { useTenantUsers } from '@/lib/adminQueries';
import { timeAgo } from '@/lib/format';
import { useDebounced } from '@/lib/hooks';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

/** Everyone who can sign in: roles, active or not, last sign-in. Adding and editing users stays on the website. */
export default function Users() {
  const { colors } = useTheme();
  const [search, setSearch] = useState('');
  const q = useTenantUsers(useDebounced(search.trim()));
  const rows = q.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <FlatList
      style={{ flex: 1, backgroundColor: colors.background }}
      data={rows}
      keyExtractor={(x) => String(x.id)}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm, width: '100%', maxWidth: 760, alignSelf: 'center' }}
      ListHeaderComponent={<Field label="Search" value={search} onChangeText={setSearch} placeholder="Name or email" autoCorrect={false} autoCapitalize="none" />}
      renderItem={({ item: u }) => (
        <Card>
          <Row gap={spacing.md} align="flex-start">
            <Avatar name={u.fullName} size={40} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <T v="bodyStrong" numberOfLines={1}>{u.fullName}</T>
              <T v="small" muted numberOfLines={1}>{u.email}</T>
              <T v="caption" muted>{u.roles || 'No role'} · {u.lastLoginAtUtc ? `signed in ${timeAgo(u.lastLoginAtUtc)}` : 'never signed in'}</T>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 4 }}>
              {u.isOwner ? <Pill label="Owner" tone="accent" /> : null}
              {!u.isActive ? <Pill label="Inactive" tone="neutral" /> : null}
            </View>
          </Row>
        </Card>
      )}
      ListEmptyComponent={q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : <Empty icon="people-outline" title="No users found" />}
      onEndReached={() => q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage()}
      onEndReachedThreshold={0.4}
      ListFooterComponent={q.isFetchingNextPage ? <ActivityIndicator color={colors.accent} style={{ marginVertical: spacing.lg }} /> : undefined}
      refreshing={q.isRefetching}
      onRefresh={() => q.refetch()}
    />
  );
}
