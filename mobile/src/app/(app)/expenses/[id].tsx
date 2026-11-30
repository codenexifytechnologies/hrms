import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { useFeedback } from '@/components/Feedback';
import { Button, Card, ErrorView, ListRow, LoadingCards, Pill, Row, Screen, SectionTitle, T } from '@/components/ui';
import { useRun } from '@/components/useRun';
import { openFile } from '@/lib/files';
import { formatDate, humanize, money, toIsoDate } from '@/lib/format';
import { useCancelExpense, useDecideExpense, useExpense } from '@/lib/selfServiceQueries';
import { statusTone } from '@/lib/tones';
import { spacing } from '@/theme/theme';

/** One expense claim: items and receipts; the claimant can cancel, the manager approves or rejects. */
export default function ExpenseClaim() {
  const { id, mode } = useLocalSearchParams<{ id: string; mode?: string }>();
  const asManager = mode === 'review';
  const q = useExpense(Number(id), asManager ? 'review' : 'mine');
  const cancel = useCancelExpense();
  const decide = useDecideExpense();
  const run = useRun();
  const { confirm } = useFeedback();
  const v = q.data;
  const c = v?.claim;

  const reject = async () => {
    const notes = await confirm({ title: 'Reject this claim?', message: `${c?.employeeName} will see your reason.`, confirm: 'Reject', danger: true, input: { placeholder: 'Reason (required)', required: true } });
    if (typeof notes !== 'string') return;
    if (await run(() => decide.mutateAsync({ id: Number(id), approve: false, notes }), 'Claim rejected.')) router.back();
  };
  const approve = async () => {
    if (await run(() => decide.mutateAsync({ id: Number(id), approve: true }), 'Approved and sent to finance.')) router.back();
  };
  const withdraw = async () => {
    if (await confirm({ title: 'Cancel this claim?', confirm: 'Cancel claim', cancel: 'Keep it', danger: true })) await run(() => cancel.mutateAsync(Number(id)), 'Claim cancelled.');
  };

  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}
      footer={c && asManager && c.status === 'Submitted' ? (
        <Row gap={spacing.sm}>
          <View style={{ flex: 1 }}><Button title="Reject" kind="danger" full onPress={reject} loading={decide.isPending && decide.variables?.approve === false} /></View>
          <View style={{ flex: 1 }}><Button title="Approve" kind="success" full onPress={approve} loading={decide.isPending && decide.variables?.approve === true} /></View>
        </Row>
      ) : c && !asManager && c.status === 'Submitted' ? <Button title="Cancel claim" kind="secondary" full onPress={withdraw} loading={cancel.isPending} /> : undefined}>
      {q.isLoading ? <LoadingCards count={2} /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !v || !c ? null : (
        <View style={{ width: '100%', maxWidth: 680, alignSelf: 'center' }}>
          <Card>
            <Row style={{ justifyContent: 'space-between' }} align="flex-start">
              <View style={{ flex: 1, minWidth: 0 }}>
                <T v="title">{c.title}</T>
                <T v="small" muted>{asManager ? `${c.employeeName} (${c.employeeCode}) · ` : ''}Submitted {formatDate(toIsoDate(new Date(c.submittedAtUtc)))}</T>
              </View>
              <Pill label={c.status === 'ManagerApproved' ? 'With finance' : humanize(c.status)} tone={statusTone(c.status)} />
            </Row>
            <T v="display" style={{ marginTop: spacing.md }}>{money(c.total)}</T>
            {c.managerDecisionBy ? <T v="small" muted>Manager: {c.managerDecisionBy}</T> : null}
            {c.decidedBy ? <T v="small" muted>Finance: {c.decidedBy}</T> : null}
            {c.decisionNotes ? <T v="small" style={{ marginTop: spacing.xs }}>“{c.decisionNotes}”</T> : null}
            {c.paidOn ? <T v="small" muted>Paid {formatDate(c.paidOn)}{c.payout ? ` · ${c.payout === 'Payroll' ? 'with salary' : 'directly'}` : ''}{c.paymentReference ? ` · ref ${c.paymentReference}` : ''}</T> : null}
          </Card>
          <SectionTitle>Items</SectionTitle>
          <Card padded={false}>
            {v.items.map((i, n) => (
              <ListRow key={i.id} title={`${i.category} · ${money(i.amount)}`} subtitle={`${formatDate(i.date)} · ${i.description}`}
                right={i.hasReceipt ? <T v="small" color={undefined}>Receipt</T> : undefined}
                onPress={i.hasReceipt ? () => run(() => openFile(`/api/v1/me/expenses/receipt/${i.id}`, 'image/jpeg')) : undefined}
                last={n === v.items.length - 1} />
            ))}
          </Card>
        </View>
      )}
    </Screen>
  );
}
