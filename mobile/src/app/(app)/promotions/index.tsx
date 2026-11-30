import { router } from 'expo-router';
import { View } from 'react-native';
import { Avatar, Button, Card, Empty, ErrorView, LoadingCards, Pill, Row, Screen, T } from '@/components/ui';
import { formatDate, money } from '@/lib/format';
import { usePromotions } from '@/lib/managerQueries';
import { statusTone } from '@/lib/tones';
import { spacing } from '@/theme/theme';

/** Promotions I proposed or that concern my team (HR: every promotion). */
export default function Promotions() {
  const q = usePromotions();
  const d = q.data;
  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}
      footer={d?.canPropose ? <Button title="Propose a promotion" icon="trending-up" size="lg" full onPress={() => router.push('/promotions/new')} /> : undefined}>
      {q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !d?.promotions.length ? (
        <Empty icon="trending-up-outline" title="No promotions yet" message={d?.canPropose ? 'Propose a new title or salary for someone in your team. HR reviews it.' : 'Promotions for your team appear here.'} />
      ) : (
        <View style={{ gap: spacing.sm, width: '100%', maxWidth: 760, alignSelf: 'center' }}>
          {d.promotions.map((p) => (
            <Card key={p.id} onPress={() => router.push({ pathname: '/promotions/[id]', params: { id: String(p.id) } })}>
              <Row gap={spacing.md} align="flex-start">
                <Avatar name={p.employeeName} size={40} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T v="bodyStrong">{p.employeeName}</T>
                  <T v="small" muted numberOfLines={1}>{p.toTitle ? `${p.fromTitle ?? '—'} → ${p.toTitle}` : 'Salary change'}</T>
                  <T v="caption" muted>
                    From {formatDate(p.effectiveOn)}{p.proposedGross ? ` · ${money(p.proposedGross)}/yr` : ''}{p.raisePercent != null ? ` (${p.raisePercent > 0 ? '+' : ''}${p.raisePercent}%)` : ''}
                  </T>
                </View>
                <Pill label={p.status} tone={statusTone(p.status === 'Proposed' ? 'Pending' : p.status)} />
              </Row>
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}
