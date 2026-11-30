import { router } from 'expo-router';
import { View } from 'react-native';
import { Card, Empty, ErrorView, LoadingCards, Pill, Row, Screen, T } from '@/components/ui';
import { formatDate, money, monthName } from '@/lib/format';
import { usePayrollRuns } from '@/lib/hrQueries';
import { statusTone } from '@/lib/tones';
import { spacing } from '@/theme/theme';

/** Payroll runs, month by month (view only: processing and finalizing are done on the website). */
export default function PayrollRuns() {
  const q = usePayrollRuns();
  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      {q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !(q.data ?? []).length ? (
        <Empty icon="cash-outline" title="No payroll runs yet" />
      ) : (
        <View style={{ gap: spacing.sm, width: '100%', maxWidth: 760, alignSelf: 'center' }}>
          {q.data!.map((r) => (
            <Card key={r.id} onPress={() => router.push({ pathname: '/hr/payroll/[id]', params: { id: String(r.id) } })}>
              <Row style={{ justifyContent: 'space-between' }} align="flex-start">
                <View style={{ flex: 1 }}>
                  <T v="bodyStrong">{monthName(r.month)} {r.year}</T>
                  <T v="small" muted>{r.employees} employees · net {money(r.net)}</T>
                  {r.paidOn ? <T v="caption" muted>Paid {formatDate(r.paidOn)}</T> : null}
                </View>
                <Pill label={r.status} tone={statusTone(r.status === 'Finalized' ? 'Approved' : r.status === 'Processed' ? 'Pending' : r.status)} />
              </Row>
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}
