import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Card, Empty, ErrorView, LoadingCards, Pill, Row, Screen, Segmented, T } from '@/components/ui';
import { formatDate, humanize } from '@/lib/format';
import { useFeedbackInbox } from '@/lib/hrQueries';
import { statusTone } from '@/lib/tones';
import { spacing } from '@/theme/theme';

/** Anonymous feedback inbox: threads from employees who chose not to give their name. */
export default function FeedbackInbox() {
  const [all, setAll] = useState(false);
  const q = useFeedbackInbox(all);
  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <View style={{ width: '100%', maxWidth: 760, alignSelf: 'center' }}>
        <View style={{ marginBottom: spacing.md, maxWidth: 360 }}>
          <Segmented value={all ? 'all' : 'open'} onChange={(v) => setAll(v === 'all')} options={[{ value: 'open', label: 'Open' }, { value: 'all', label: 'All' }]} />
        </View>
        {q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !(q.data ?? []).length ? <Empty icon="eye-off-outline" title="Inbox is empty" /> : (
          <View style={{ gap: spacing.sm }}>
            {q.data!.map((f) => (
              <Card key={f.id} onPress={() => router.push({ pathname: '/hr/feedback/[id]', params: { id: String(f.id) } })}>
                <Row style={{ justifyContent: 'space-between' }} align="flex-start">
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <T v="bodyStrong" numberOfLines={1}>{f.subject}</T>
                    <T v="small" muted>{f.category} · {formatDate(f.createdOn)} · {f.messages} message{f.messages === 1 ? '' : 's'}</T>
                  </View>
                  <Pill label={f.awaitingHr ? 'Reply needed' : humanize(f.status)} tone={f.awaitingHr ? 'warning' : statusTone(f.status)} />
                </Row>
              </Card>
            ))}
          </View>
        )}
      </View>
    </Screen>
  );
}
