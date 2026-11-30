import { View } from 'react-native';
import { Button, Card, Empty, ErrorView, IconBadge, LoadingCards, Pill, Row, Screen, T } from '@/components/ui';
import { useRun } from '@/components/useRun';
import { formatDate, humanize } from '@/lib/format';
import { useAcknowledgeAsset, useAssets } from '@/lib/selfServiceQueries';
import { spacing } from '@/theme/theme';

/** Company assets issued to me (laptop, phone, ID card…); confirm receipt of new ones. */
export default function Assets() {
  const q = useAssets();
  const ack = useAcknowledgeAsset();
  const run = useRun();

  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      {q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : (q.data ?? []).length === 0 ? (
        <Empty icon="laptop-outline" title="No assets with you" message="Equipment the company issues to you appears here." />
      ) : (
        <View style={{ gap: spacing.md }}>
          {q.data!.map((a) => (
            <Card key={a.assignmentId}>
              <Row gap={spacing.md} align="flex-start">
                <IconBadge icon="laptop-outline" tone="accent" />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T v="bodyStrong">{a.name}</T>
                  <T v="small" muted>{[a.category, a.assetTag, a.serialNumber ? `S/N ${a.serialNumber}` : null].filter(Boolean).join(' · ')}</T>
                  <T v="caption" muted style={{ marginTop: 2 }}>Issued {formatDate(a.assignedOn)} · {humanize(a.condition)} condition</T>
                </View>
                <Pill label={a.acknowledged ? 'Received' : 'Confirm'} tone={a.acknowledged ? 'success' : 'warning'} />
              </Row>
              {!a.acknowledged ? (
                <View style={{ marginTop: spacing.md }}>
                  <Button title="I have received this" icon="checkmark-done" loading={ack.isPending && ack.variables === a.assignmentId}
                    onPress={() => run(() => ack.mutateAsync(a.assignmentId), 'Thanks — receipt confirmed.')} />
                </View>
              ) : null}
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}
