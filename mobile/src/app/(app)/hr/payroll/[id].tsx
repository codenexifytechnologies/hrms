import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, View } from 'react-native';
import { Card, Empty, ErrorView, Field, Grid, LoadingCards, Pill, Row, Stat, T } from '@/components/ui';
import { money, monthName } from '@/lib/format';
import { usePayrollRun } from '@/lib/hrQueries';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

/** One payroll run: totals and each employee's pay, with holds and warnings flagged. */
export default function PayrollRun() {
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = usePayrollRun(Number(id));
  const [search, setSearch] = useState('');
  const lines = useMemo(() => {
    const s = search.trim().toLowerCase();
    const all = q.data?.lines ?? [];
    return s ? all.filter((l) => l.name.toLowerCase().includes(s) || l.code.toLowerCase().includes(s)) : all;
  }, [q.data, search]);
  const r = q.data?.run;
  if (q.isLoading) return <View style={{ flex: 1, padding: spacing.lg, backgroundColor: colors.background }}><LoadingCards /></View>;
  if (q.isError || !r) return <View style={{ flex: 1, backgroundColor: colors.background }}><ErrorView error={q.error} onRetry={() => q.refetch()} /></View>;
  return (
    <FlatList
      style={{ flex: 1, backgroundColor: colors.background }}
      data={lines}
      keyExtractor={(l) => String(l.id)}
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm, width: '100%', maxWidth: 760, alignSelf: 'center' }}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={
        <View style={{ marginBottom: spacing.sm }}>
          <Row style={{ justifyContent: 'space-between' }}><T v="title">{monthName(r.month)} {r.year}</T><Pill label={r.status} tone="info" /></Row>
          <View style={{ marginTop: spacing.md }}>
            <Grid columns={2} min={2}>
              <Stat label="Gross" value={money(r.gross)} icon="trending-up-outline" tone="accent" />
              <Stat label="Net pay" value={money(r.net)} icon="wallet-outline" tone="success" />
              <Stat label="Deductions" value={money(r.deductions)} icon="remove-circle-outline" tone="warning" />
              <Stat label="Employer cost" value={money(r.employerCost)} icon="business-outline" tone="info" />
            </Grid>
          </View>
          <View style={{ marginTop: spacing.md }}><Field label="Find an employee" value={search} onChangeText={setSearch} placeholder="Name or code" autoCorrect={false} /></View>
          <T v="caption" muted>Processing, LOP changes, holds and finalizing are done on the website.</T>
        </View>
      }
      renderItem={({ item: l }) => (
        <Card accent={l.onHold ? colors.danger : l.warnings ? colors.warning : undefined}>
          <Row style={{ justifyContent: 'space-between' }} align="flex-start">
            <View style={{ flex: 1, minWidth: 0 }}>
              <T v="bodyStrong" numberOfLines={1}>{l.name}</T>
              <T v="caption" muted>{l.code}{l.department ? ` · ${l.department}` : ''} · {l.paidDays} paid days{l.lopDays ? ` · ${l.lopOverride ?? l.lopDays} LOP` : ''}</T>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <T v="bodyStrong">{money(l.net)}</T>
              <T v="caption" muted>gross {money(l.gross)}</T>
            </View>
          </Row>
          {l.onHold ? <T v="small" color={colors.danger} style={{ marginTop: 4 }}>On hold{l.holdReason ? `: ${l.holdReason}` : ''}</T> : null}
          {l.warnings ? <T v="small" color={colors.warning} style={{ marginTop: 4 }}>{l.warnings}</T> : null}
        </Card>
      )}
      ListEmptyComponent={<Empty icon="people-outline" title="No one matches" />}
      refreshing={q.isRefetching}
      onRefresh={() => q.refetch()}
    />
  );
}
