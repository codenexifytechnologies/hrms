import { Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { Button, Card, ErrorView, LoadingCards, Row, Screen, SectionTitle, T } from '@/components/ui';
import { useRun } from '@/components/useRun';
import { openFile } from '@/lib/files';
import { money, monthName } from '@/lib/format';
import { usePayslip } from '@/lib/queries';
import type { PayslipLine } from '@/lib/types';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

function Lines({ title, lines, total, sign }: { title: string; lines: PayslipLine[]; total?: number; sign?: string }) {
  const { colors } = useTheme();
  if (lines.length === 0) return null;
  return (
    <View style={{ flex: 1 }}>
      <SectionTitle>{title}</SectionTitle>
      <Card>
        {lines.map((l) => (
          <Row key={l.name} style={{ justifyContent: 'space-between', paddingVertical: 6 }}>
            <T style={{ flex: 1 }}>{l.name}</T>
            <T v="bodyStrong">{sign}{money(l.amount, 2)}</T>
          </Row>
        ))}
        {total != null ? (
          <Row style={{ justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: colors.border, marginTop: spacing.sm, paddingTop: spacing.sm }}>
            <T v="bodyStrong">Total</T>
            <T v="bodyStrong">{sign}{money(total, 2)}</T>
          </Row>
        ) : null}
      </Card>
    </View>
  );
}

export default function PayslipDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, sizeClass } = useTheme();
  const q = usePayslip(Number(id));
  const p = q.data;
  const run = useRun();
  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <Stack.Screen options={{ title: p ? `${monthName(p.month)} ${p.year}` : 'Payslip' }} />
      {q.isLoading ? <LoadingCards /> : q.isError || !p ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : (
        <>
          <Card style={{ backgroundColor: colors.accent, borderColor: colors.accent }}>
            <T v="caption" color="rgba(255,255,255,0.8)">NET PAY · {monthName(p.month).toUpperCase()} {p.year}</T>
            <T v="display" color="#FFFFFF" style={{ marginTop: spacing.xs, fontSize: 34 }}>{money(p.netPay, 2)}</T>
            <Row gap={spacing.xl} wrap style={{ marginTop: spacing.md }}>
              <View><T v="caption" color="rgba(255,255,255,0.75)">PAID DAYS</T><T v="bodyStrong" color="#FFFFFF">{p.paidDays} / {p.daysInMonth}</T></View>
              <View><T v="caption" color="rgba(255,255,255,0.75)">LOP DAYS</T><T v="bodyStrong" color="#FFFFFF">{p.lopDays}</T></View>
              <View><T v="caption" color="rgba(255,255,255,0.75)">TAX REGIME</T><T v="bodyStrong" color="#FFFFFF">{p.regime}</T></View>
            </Row>
          </Card>
          <View style={{ flexDirection: sizeClass === 'compact' ? 'column' : 'row', gap: sizeClass === 'compact' ? 0 : spacing.lg }}>
            <Lines title="Earnings" lines={p.earnings} total={p.grossEarnings} />
            <Lines title="Deductions" lines={p.deductions} total={p.totalDeductions} sign="−" />
          </View>
          <Lines title="Paid by the company (not in your pay)" lines={p.employerContributions} />
          <View style={{ marginTop: spacing.lg }}>
            <Button title="Download payslip (PDF)" icon="download-outline" kind="secondary" full
              onPress={() => run(() => openFile(`/api/v1/me/payslips/${p.id}/pdf`))} />
          </View>
          <T v="caption" muted center style={{ marginTop: spacing.xl }}>{p.organization} · payroll {p.status.toLowerCase()}</T>
        </>
      )}
    </Screen>
  );
}
