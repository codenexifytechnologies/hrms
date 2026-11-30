import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Empty, ErrorView, LoadingCards, Pill, Row, Screen, Segmented, T } from '@/components/ui';
import { formatDate, humanize } from '@/lib/format';
import { useTravel } from '@/lib/selfServiceQueries';
import type { TravelRow } from '@/lib/selfServiceTypes';
import { statusTone } from '@/lib/tones';
import { spacing } from '@/theme/theme';

/** My business trips (and requests from my team waiting for approval). */
export default function Travel() {
  const q = useTravel();
  const [tab, setTab] = useState<'mine' | 'approve'>('mine');
  const approve = q.data?.toApprove ?? [];
  const rows = tab === 'approve' ? approve : q.data?.mine ?? [];

  const card = (t: TravelRow) => (
    <Card key={t.id} onPress={() => router.push({ pathname: '/travel/[id]', params: { id: String(t.id) } })}>
      <Row style={{ justifyContent: 'space-between' }} align="flex-start">
        <View style={{ flex: 1, minWidth: 0 }}>
          <T v="bodyStrong" numberOfLines={1}>{t.fromCity} → {t.toCity}</T>
          <T v="small" muted numberOfLines={1}>{tab === 'approve' ? `${t.employeeName} · ` : ''}{t.purpose}</T>
          <T v="caption" muted>{formatDate(t.departOn, { weekday: true })}{t.returnOn ? ` – ${formatDate(t.returnOn, { weekday: true })}` : ' · one way'} · {humanize(t.mode)}</T>
        </View>
        <Pill label={humanize(t.status)} tone={statusTone(t.status)} />
      </Row>
    </Card>
  );

  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}
      footer={<Button title="Request a trip" icon="airplane" size="lg" full onPress={() => router.push('/travel/new')} />}>
      {approve.length > 0 ? (
        <View style={{ maxWidth: 420, marginBottom: spacing.lg }}>
          <Segmented value={tab} onChange={setTab} options={[{ value: 'mine', label: 'My trips' }, { value: 'approve', label: 'To approve', count: approve.length }]} />
        </View>
      ) : null}
      {q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : rows.length === 0 ? (
        <Empty icon="airplane-outline" title={tab === 'approve' ? 'Nothing to approve' : 'No trips yet'}
          message={tab === 'approve' ? 'Travel requests from your team appear here.' : 'Request travel; once approved, the travel desk books it.'} />
      ) : <View style={{ gap: spacing.sm }}>{rows.map(card)}</View>}
    </Screen>
  );
}
