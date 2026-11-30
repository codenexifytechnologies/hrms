import { router } from 'expo-router';
import { View } from 'react-native';
import { Card, Empty, ErrorView, IconBadge, LoadingCards, Pill, Row, Screen, T } from '@/components/ui';
import { formatDate, toIsoDate } from '@/lib/format';
import { useSignatures } from '@/lib/selfServiceQueries';
import { statusTone } from '@/lib/tones';
import { spacing } from '@/theme/theme';

/** Letters HR asked me to accept electronically (offer letters, policies…). */
export default function Letters() {
  const q = useSignatures();
  const rows = [...(q.data ?? [])].sort((a, b) => (a.status === 'Pending' ? -1 : 0) - (b.status === 'Pending' ? -1 : 0));
  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      {q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : rows.length === 0 ? (
        <Empty icon="create-outline" title="No letters to sign" message="When HR sends you a letter to accept, it appears here." />
      ) : (
        <View style={{ gap: spacing.sm }}>
          {rows.map((s) => (
            <Card key={s.id} onPress={() => router.push({ pathname: '/sign/[id]', params: { id: String(s.id) } })}>
              <Row gap={spacing.md}>
                <IconBadge icon="document-text-outline" tone={s.status === 'Pending' ? 'warning' : 'accent'} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T v="bodyStrong" numberOfLines={2}>{s.subject}</T>
                  <T v="small" muted>{s.letterNumber} · from {s.requestedBy} · {formatDate(toIsoDate(new Date(s.requestedAtUtc)))}</T>
                </View>
                <Pill label={s.status === 'Pending' ? 'To sign' : s.status} tone={statusTone(s.status)} />
              </Row>
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}
