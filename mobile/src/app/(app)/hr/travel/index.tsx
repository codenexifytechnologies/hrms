import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Chips } from '@/components/Choice';
import { Card, Empty, ErrorView, LoadingCards, Pill, Row, Screen, T } from '@/components/ui';
import { formatDate, humanize } from '@/lib/format';
import { useHrTravel } from '@/lib/hrQueries';
import { statusTone } from '@/lib/tones';
import { spacing } from '@/theme/theme';

const statuses = [{ value: '', label: 'All' }, { value: 'Submitted', label: 'Awaiting' }, { value: 'Approved', label: 'To book' }, { value: 'Booked', label: 'Booked' },
  { value: 'Completed', label: 'Completed' }, { value: 'Rejected', label: 'Rejected' }];

/** Travel desk: everyone's trips — book approved ones, record advances, close finished ones. */
export default function TravelDesk() {
  const [status, setStatus] = useState('Approved');
  const q = useHrTravel(status);
  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <View style={{ width: '100%', maxWidth: 760, alignSelf: 'center' }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}><Chips options={statuses} value={status} onChange={setStatus} /></ScrollView>
        {q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !(q.data ?? []).length ? <Empty icon="airplane-outline" title="No trips here" /> : (
          <View style={{ gap: spacing.sm }}>
            {q.data!.map((t) => (
              <Card key={t.id} onPress={() => router.push({ pathname: '/hr/travel/[id]', params: { id: String(t.id) } })}>
                <Row style={{ justifyContent: 'space-between' }} align="flex-start">
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <T v="bodyStrong" numberOfLines={1}>{t.employeeName} · {t.fromCity} → {t.toCity}</T>
                    <T v="small" muted numberOfLines={1}>{t.purpose}</T>
                    <T v="caption" muted>{formatDate(t.departOn, { weekday: true })}{t.returnOn ? ` – ${formatDate(t.returnOn)}` : ''} · {humanize(t.mode)}{t.hasTicket ? ' · ticket' : ''}</T>
                  </View>
                  <Pill label={humanize(t.status)} tone={statusTone(t.status)} />
                </Row>
              </Card>
            ))}
          </View>
        )}
      </View>
    </Screen>
  );
}
