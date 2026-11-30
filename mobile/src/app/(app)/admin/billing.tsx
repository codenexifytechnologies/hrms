import { ActivityIndicator, FlatList, View } from 'react-native';
import { Button, Card, Empty, ErrorView, LoadingCards, Pill, Row, T } from '@/components/ui';
import { useRun } from '@/components/useRun';
import { useInvoices } from '@/lib/adminQueries';
import { openFile } from '@/lib/files';
import { formatDate, humanize, money } from '@/lib/format';
import { openWebPortal } from '@/lib/webPortal';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

const tone = (status: string, overdue: boolean) =>
  overdue ? 'danger' as const : status === 'Paid' ? 'success' as const : status === 'Void' ? 'neutral' as const : 'warning' as const;

/** Invoices with their PDF. Paying an invoice opens the website's checkout. */
export default function Billing() {
  const { colors } = useTheme();
  const run = useRun();
  const q = useInvoices();
  const rows = q.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <FlatList
      style={{ flex: 1, backgroundColor: colors.background }}
      data={rows}
      keyExtractor={(x) => String(x.id)}
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm, width: '100%', maxWidth: 760, alignSelf: 'center' }}
      renderItem={({ item: x }) => (
        <Card>
          <Row gap={spacing.md} align="flex-start">
            <View style={{ flex: 1, minWidth: 0 }}>
              <T v="bodyStrong">{x.number}</T>
              <T v="small" muted>{humanize(x.purpose)} · {formatDate(x.invoiceDate, { year: true })} · due {formatDate(x.dueDate)}</T>
              <T v="small">{money(x.total, 2)}{x.balance > 0 && x.balance !== x.total ? ` · ${money(x.balance, 2)} due` : ''}</T>
            </View>
            <Pill label={x.overdue ? 'Overdue' : humanize(x.status)} tone={tone(x.status, x.overdue)} />
          </Row>
          <Row gap={spacing.sm} style={{ marginTop: spacing.md }}>
            <Button title="PDF" size="sm" kind="secondary" icon="document-outline" onPress={() => run(() => openFile(`/api/v1/admin/billing/invoices/${x.id}/pdf`))} />
            {x.balance > 0 && x.status !== 'Void' && x.status !== 'Draft'
              ? <Button title="Pay on the website" size="sm" icon="open-outline" onPress={() => openWebPortal('/org/billing')} /> : null}
          </Row>
        </Card>
      )}
      ListEmptyComponent={q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : <Empty icon="receipt-outline" title="No invoices yet" />}
      onEndReached={() => q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage()}
      onEndReachedThreshold={0.4}
      ListFooterComponent={q.isFetchingNextPage ? <ActivityIndicator color={colors.accent} style={{ marginVertical: spacing.lg }} /> : undefined}
      refreshing={q.isRefetching}
      onRefresh={() => q.refetch()}
    />
  );
}
