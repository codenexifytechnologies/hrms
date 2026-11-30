import { router } from 'expo-router';
import { Card, Empty, ErrorView, Grid, IconBadge, LoadingCards, Row, Screen, T } from '@/components/ui';
import { money, monthName } from '@/lib/format';
import { usePayslips } from '@/lib/queries';
import { spacing } from '@/theme/theme';
import { View } from 'react-native';

export default function Payslips() {
  const q = usePayslips();
  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      {q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : (q.data ?? []).length === 0 ? (
        <Empty icon="wallet-outline" title="No payslips yet" message="Your payslip appears here once payroll for the month is finalised." />
      ) : (
        <Grid gap={spacing.md}>
          {q.data!.map((p) => (
            <Card key={p.id} onPress={() => router.push(`/payslips/${p.id}`)}>
              <Row gap={spacing.md}>
                <IconBadge icon="document-text-outline" tone="success" />
                <View style={{ flex: 1 }}>
                  <T v="bodyStrong">{monthName(p.month)} {p.year}</T>
                  <T v="small" muted>Net pay</T>
                </View>
                <T v="heading">{money(p.netPay)}</T>
              </Row>
            </Card>
          ))}
        </Grid>
      )}
    </Screen>
  );
}
