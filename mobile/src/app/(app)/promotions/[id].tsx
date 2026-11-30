import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { useFeedback } from '@/components/Feedback';
import { Button, Card, ErrorView, LoadingCards, Pill, Row, Screen, SectionTitle, T } from '@/components/ui';
import { useRun } from '@/components/useRun';
import { formatDate, money, toIsoDate } from '@/lib/format';
import { useApplyPromotion, useDecidePromotion, usePromotion, useWithdrawPromotion } from '@/lib/managerQueries';
import { statusTone } from '@/lib/tones';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

/** A promotion case: proposal, decision and when it takes effect. HR approves or rejects; the proposer can withdraw. */
export default function PromotionCase() {
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = usePromotion(Number(id));
  const decide = useDecidePromotion();
  const withdraw = useWithdrawPromotion();
  const apply = useApplyPromotion();
  const run = useRun();
  const { confirm } = useFeedback();
  const d = q.data;
  const p = d?.row;

  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}
      footer={d?.canDecide ? (
        <Row gap={spacing.sm}>
          <View style={{ flex: 1 }}><Button title="Reject" kind="danger" full onPress={async () => {
            const note = await confirm({ title: 'Reject this promotion?', confirm: 'Reject', danger: true, input: { placeholder: 'Reason (required)', required: true } });
            if (typeof note === 'string') await run(() => decide.mutateAsync({ id: Number(id), approve: false, note }), 'Rejected.');
          }} /></View>
          <View style={{ flex: 1 }}><Button title="Approve" kind="success" full loading={decide.isPending} onPress={() => run(() => decide.mutateAsync({ id: Number(id), approve: true }), 'Approved.')} /></View>
        </Row>
      ) : undefined}>
      {q.isLoading ? <LoadingCards count={2} /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !d || !p ? null : (
        <View style={{ width: '100%', maxWidth: 680, alignSelf: 'center' }}>
          <Row style={{ justifyContent: 'space-between' }} align="flex-start">
            <View style={{ flex: 1 }}><T v="title">{p.employeeName}</T><T v="small" muted>{p.employeeCode} · proposed by {p.proposedBy}</T></View>
            <Pill label={p.status} tone={statusTone(p.status === 'Proposed' ? 'Pending' : p.status)} />
          </Row>
          <Card style={{ marginTop: spacing.md }}>
            {p.toTitle ? <View style={{ marginBottom: spacing.md }}><T v="caption" muted>TITLE</T><T v="bodyStrong">{p.fromTitle ?? '—'} → {p.toTitle}</T></View> : null}
            {p.proposedGross ? (
              <View style={{ marginBottom: spacing.md }}>
                <T v="caption" muted>ANNUAL GROSS</T>
                <T v="bodyStrong">{p.currentGross ? `${money(p.currentGross)} → ` : ''}{money(p.proposedGross)}{p.raisePercent != null ? ` (${p.raisePercent > 0 ? '+' : ''}${p.raisePercent}%)` : ''}</T>
              </View>
            ) : null}
            <T v="caption" muted>EFFECTIVE FROM</T>
            <T v="bodyStrong">{formatDate(p.effectiveOn)}</T>
          </Card>
          <SectionTitle>Why</SectionTitle>
          <Card><T>{d.justification}</T>{d.reviewName ? <T v="small" muted style={{ marginTop: spacing.sm }}>Based on {d.reviewName}{d.reviewRating ? ` (rating ${d.reviewRating})` : ''}</T> : null}</Card>
          {d.decidedByName ? (
            <>
              <SectionTitle>Decision</SectionTitle>
              <Card>
                <T v="bodyStrong">{d.decidedByName}{d.decidedAtUtc ? `, ${formatDate(toIsoDate(new Date(d.decidedAtUtc)))}` : ''}</T>
                {d.decisionNote ? <T style={{ marginTop: 4 }}>“{d.decisionNote}”</T> : null}
                {d.appliedAtUtc ? <T v="small" color={colors.success} style={{ marginTop: 4 }}>Applied {formatDate(toIsoDate(new Date(d.appliedAtUtc)))}: the new title and salary are in place.</T> : null}
                {p.applyError ? <T v="small" color={colors.danger} style={{ marginTop: 4 }}>Couldn’t apply: {p.applyError}</T> : null}
              </Card>
            </>
          ) : null}
          <View style={{ gap: spacing.sm, marginTop: spacing.xl }}>
            {d.canRetry ? <Button title="Apply now" kind="secondary" full loading={apply.isPending} onPress={() => run(() => apply.mutateAsync(Number(id)), 'Applied.')} /> : null}
            {d.canWithdraw ? <Button title="Withdraw proposal" kind="ghost" full onPress={async () => {
              if (await confirm({ title: 'Withdraw this proposal?', confirm: 'Withdraw', danger: true })) await run(() => withdraw.mutateAsync(Number(id)), 'Proposal withdrawn.');
            }} /> : null}
          </View>
        </View>
      )}
    </Screen>
  );
}
