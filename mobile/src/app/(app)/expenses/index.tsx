import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Empty, ErrorView, LoadingCards, Pill, Row, Screen, Segmented, T } from '@/components/ui';
import { formatDate, humanize, money, toIsoDate } from '@/lib/format';
import { useExpenses } from '@/lib/selfServiceQueries';
import type { ExpenseClaimRow } from '@/lib/selfServiceTypes';
import { statusTone } from '@/lib/tones';
import { spacing } from '@/theme/theme';

/** My expense claims (and, for managers, the team's claims waiting for a decision). */
export default function Expenses() {
  const q = useExpenses();
  const [tab, setTab] = useState<'mine' | 'review'>('mine');
  const review = q.data?.toReview ?? [];
  const rows = tab === 'review' ? review : q.data?.mine ?? [];

  const card = (c: ExpenseClaimRow) => (
    <Card key={c.id} onPress={() => router.push({ pathname: '/expenses/[id]', params: { id: String(c.id), mode: tab } })}>
      <Row style={{ justifyContent: 'space-between' }} align="flex-start">
        <View style={{ flex: 1, minWidth: 0 }}>
          <T v="bodyStrong" numberOfLines={1}>{c.title}</T>
          <T v="small" muted>
            {tab === 'review' ? `${c.employeeName} · ` : ''}{c.itemCount} item{c.itemCount === 1 ? '' : 's'} · {formatDate(toIsoDate(new Date(c.submittedAtUtc)))}
          </T>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          <T v="bodyStrong">{money(c.total)}</T>
          <Pill label={c.status === 'ManagerApproved' ? 'With finance' : humanize(c.status)} tone={statusTone(c.status)} />
        </View>
      </Row>
    </Card>
  );

  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}
      footer={<Button title="New claim" icon="add" size="lg" full onPress={() => router.push('/expenses/new')} />}>
      {review.length > 0 ? (
        <View style={{ maxWidth: 420, marginBottom: spacing.lg }}>
          <Segmented value={tab} onChange={setTab} options={[{ value: 'mine', label: 'My claims' }, { value: 'review', label: 'To review', count: review.length }]} />
        </View>
      ) : null}
      {q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : rows.length === 0 ? (
        <Empty icon="receipt-outline" title={tab === 'review' ? 'Nothing to review' : 'No claims yet'}
          message={tab === 'review' ? 'Claims from your team appear here.' : 'Claim travel, meals and other work costs, with a photo of the receipt.'} />
      ) : <View style={{ gap: spacing.sm }}>{rows.map(card)}</View>}
    </Screen>
  );
}
