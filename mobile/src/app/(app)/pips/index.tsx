import { router } from 'expo-router';
import { View } from 'react-native';
import { Avatar, Button, Card, Empty, ErrorView, LoadingCards, Pill, Row, Screen, SectionTitle, T } from '@/components/ui';
import { formatDate, humanize } from '@/lib/format';
import type { PipRow } from '@/lib/managerTypes';
import { usePips } from '@/lib/managerQueries';
import { statusTone } from '@/lib/tones';
import { spacing } from '@/theme/theme';

const tone = (s: PipRow['status']) => statusTone(s === 'Active' ? 'Open' : s === 'Passed' ? 'Completed' : s === 'NotPassed' ? 'Rejected' : s);

/** Improvement plans: my own (if any), and the ones for my team (HR: everyone's). */
export default function Pips() {
  const q = usePips();
  const d = q.data;
  const card = (p: PipRow, showName: boolean) => (
    <Card key={p.id} onPress={() => router.push({ pathname: '/pips/[id]', params: { id: String(p.id) } })}>
      <Row gap={spacing.md} align="flex-start">
        {showName ? <Avatar name={p.employeeName} size={40} /> : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          <T v="bodyStrong">{showName ? p.employeeName : 'My improvement plan'}</T>
          <T v="small" muted>{formatDate(p.startsOn)} – {formatDate(p.endsOn)} · {p.met}/{p.objectives} objectives met{p.managerName && showName ? ` · ${p.managerName}` : ''}</T>
        </View>
        <Pill label={p.status === 'NotPassed' ? 'Not passed' : humanize(p.status)} tone={tone(p.status)} />
      </Row>
    </Card>
  );
  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}
      footer={d?.canCreate ? <Button title="New improvement plan" icon="add" size="lg" full onPress={() => router.push('/pips/edit')} /> : undefined}>
      {q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !d ? null : !d.mine.length && !d.team.length ? (
        <Empty icon="clipboard-outline" title="No improvement plans" message="A plan sets clear objectives and support for someone who needs to improve, over 2 weeks to 6 months." />
      ) : (
        <View style={{ width: '100%', maxWidth: 760, alignSelf: 'center' }}>
          {d.mine.length ? <><T v="heading">Mine</T><View style={{ gap: spacing.sm, marginTop: spacing.sm }}>{d.mine.map((p) => card(p, false))}</View></> : null}
          {d.team.length ? <><SectionTitle>{d.isHr ? 'Everyone' : 'My team'}</SectionTitle><View style={{ gap: spacing.sm }}>{d.team.map((p) => card(p, true))}</View></> : null}
        </View>
      )}
    </Screen>
  );
}
