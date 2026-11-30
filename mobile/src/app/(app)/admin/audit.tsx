import { ActivityIndicator, FlatList, View } from 'react-native';
import { Card, Empty, ErrorView, LoadingCards, Row, T } from '@/components/ui';
import { useAudit } from '@/lib/adminQueries';
import { formatDate, formatTime, humanize } from '@/lib/format';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

/** Audit trail: who changed what, newest first. */
export default function Audit() {
  const { colors } = useTheme();
  const q = useAudit();
  const rows = q.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <FlatList
      style={{ flex: 1, backgroundColor: colors.background }}
      data={rows}
      keyExtractor={(x) => String(x.id)}
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm, width: '100%', maxWidth: 760, alignSelf: 'center' }}
      renderItem={({ item: a }) => (
        <Card>
          <Row style={{ justifyContent: 'space-between' }} align="flex-start">
            <View style={{ flex: 1, minWidth: 0 }}>
              <T v="bodyStrong">{humanize(a.action)} · {humanize(a.entityType)}{a.entityId ? ` #${a.entityId}` : ''}</T>
              <T v="small" muted>{a.actorName ?? (a.actorType ? humanize(a.actorType) : 'System')}{a.ipAddress ? ` · ${a.ipAddress}` : ''}</T>
            </View>
            <T v="caption" muted>{formatDate(a.timestampUtc)} {formatTime(a.timestampUtc)}</T>
          </Row>
          {a.details ? <T v="small" style={{ marginTop: spacing.xs }} numberOfLines={4}>{a.details}</T> : null}
        </Card>
      )}
      ListEmptyComponent={q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : <Empty icon="list-outline" title="Nothing recorded yet" />}
      onEndReached={() => q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage()}
      onEndReachedThreshold={0.4}
      ListFooterComponent={q.isFetchingNextPage ? <ActivityIndicator color={colors.accent} style={{ marginVertical: spacing.lg }} /> : undefined}
      refreshing={q.isRefetching}
      onRefresh={() => q.refetch()}
    />
  );
}
