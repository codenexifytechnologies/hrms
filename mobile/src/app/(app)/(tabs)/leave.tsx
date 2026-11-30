import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFeedback } from '@/components/Feedback';
import { PageHeader } from '@/components/PageHeader';
import { Button, Card, Empty, ErrorView, Grid, LoadingCards, Pill, Row, Screen, Segmented, SectionTitle, T, useTone } from '@/components/ui';
import { Appear, BalanceTiles } from '@/features/leave/LeaveTiles';
import { days, formatRange, monthName, parseDate, timeAgo } from '@/lib/format';
import { useBalances, useCancelLeave, useMyLeave } from '@/lib/queries';
import { leaveTone } from '@/lib/tones';
import type { MyLeave } from '@/lib/types';
import { fonts, spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

function LeaveCard({ l }: { l: MyLeave }) {
  const cancel = useCancelLeave();
  const { confirm, toast } = useFeedback();
  const ask = async () => {
    if (!(await confirm({ title: 'Cancel this leave request?', message: `${l.leaveType}, ${formatRange(l.from, l.to)}.`, confirm: 'Cancel request', cancel: 'Keep', danger: true }))) return;
    try {
      await cancel.mutateAsync(l.id);
      toast('Leave request cancelled.');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Couldn’t cancel.', 'error');
    }
  };
  const tone = useTone(leaveTone[l.status]);
  const from = parseDate(l.from);
  const cancellable = l.status === 'Pending' || (l.status === 'Approved' && l.from > new Date().toISOString().slice(0, 10));
  return (
    <Card style={{ minHeight: 132 }}>
      <Row gap={spacing.md} align="flex-start">
        {/* Date badge in the status colour: day and month of the first day. */}
        <View style={[styles.date, { backgroundColor: tone.bg }]}>
          <Text style={[styles.dateDay, { color: tone.fg }]}>{from.getDate()}</Text>
          <Text style={[styles.dateMonth, { color: tone.fg }]}>{monthName(from.getMonth() + 1, false).toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Row style={{ justifyContent: 'space-between' }} align="flex-start">
            <T v="bodyStrong" numberOfLines={1} style={{ flex: 1 }}>{l.leaveType}</T>
            <Pill label={l.status} tone={leaveTone[l.status]} />
          </Row>
          <T v="small" muted>{formatRange(l.from, l.to)} · {l.isHalfDay ? `half day${l.session ? ` (${l.session === 'FirstHalf' ? 'morning' : 'afternoon'})` : ''}` : days(l.days)}</T>
          <T v="small" style={{ marginTop: spacing.xs }} numberOfLines={1}>{l.decisionNotes ? `“${l.decisionNotes}” — ${l.decidedBy}` : l.reason || ' '}</T>
        </View>
      </Row>
      <Row style={{ justifyContent: 'space-between', marginTop: 'auto', paddingTop: spacing.sm }}>
        <T v="caption" muted>Applied {timeAgo(l.appliedAtUtc)}</T>
        {cancellable ? <Button title="Cancel" kind="ghost" size="sm" loading={cancel.isPending} onPress={ask} /> : <View style={{ height: 32 }} />}
      </Row>
    </Card>
  );
}

const styles = StyleSheet.create({
  date: { width: 52, height: 56, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  dateDay: { fontFamily: fonts.display, fontSize: 22, lineHeight: 24 },
  dateMonth: { fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
});

export default function Leave() {
  const { columns } = useTheme();
  const balances = useBalances();
  const mine = useMyLeave();
  const [filter, setFilter] = useState<'open' | 'all'>('open');
  const list = useMemo(() => {
    const all = mine.data ?? [];
    const today = new Date().toISOString().slice(0, 10);
    return filter === 'all' ? all : all.filter((l) => l.status === 'Pending' || (l.status === 'Approved' && l.to >= today));
  }, [mine.data, filter]);

  return (
    <View style={{ flex: 1 }}>
      <PageHeader title="Leave" right={<Button title="Apply" icon="add" size="sm" onPress={() => router.push('/leave-apply')} />} />
      <Screen onRefresh={() => { void balances.refetch(); void mine.refetch(); }} refreshing={balances.isRefetching || mine.isRefetching}>
        <SectionTitle>Balances</SectionTitle>
        {balances.isLoading ? <LoadingCards count={1} /> : balances.isError ? <ErrorView error={balances.error} onRetry={() => balances.refetch()} /> : (
          <BalanceTiles balances={balances.data ?? []} columns={Math.max(2, columns + 1)} />
        )}
        <SectionTitle action={<View style={{ width: 200 }}><Segmented value={filter} onChange={setFilter} options={[{ value: 'open', label: 'Upcoming' }, { value: 'all', label: 'This year' }]} /></View>}>
          Requests
        </SectionTitle>
        {mine.isLoading ? <LoadingCards /> : mine.isError ? <ErrorView error={mine.error} onRetry={() => mine.refetch()} /> : list.length === 0 ? (
          <Empty icon="airplane-outline" title={filter === 'open' ? 'No upcoming leave' : 'No leave this year'} message="Plan a break? Apply in a few taps."
            action={<Button title="Apply for leave" icon="add" onPress={() => router.push('/leave-apply')} />} />
        ) : (
          <Grid gap={spacing.md}>{list.map((l, i) => <Appear key={`${filter}-${l.id}`} index={i}><LeaveCard l={l} /></Appear>)}</Grid>
        )}
      </Screen>
    </View>
  );
}
