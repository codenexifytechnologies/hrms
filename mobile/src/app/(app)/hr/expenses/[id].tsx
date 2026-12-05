import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Chips } from '@/components/Choice';
import { DateField } from '@/components/DateField';
import { useFeedback } from '@/components/Feedback';
import { Sheet } from '@/components/Sheet';
import { Button, Card, ErrorView, Field, ListRow, LoadingCards, Pill, Row, Screen, SectionTitle, T } from '@/components/ui';
import { useRun } from '@/components/useRun';
import { openFile } from '@/lib/files';
import { formatDate, humanize, money, todayIso, toIsoDate } from '@/lib/format';
import { useFinanceApprove, useFinanceReject, useHrExpense, useMarkExpensePaid } from '@/lib/hrQueries';
import { statusTone } from '@/lib/tones';
import { spacing } from '@/theme/theme';

/** Finance view of a claim: approve for payroll or direct payment, reject, or record the payment. */
export default function HrExpenseClaim() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useHrExpense(Number(id));
  const approve = useFinanceApprove();
  const reject = useFinanceReject();
  const paid = useMarkExpensePaid();
  const run = useRun();
  const { confirm } = useFeedback();
  const [sheet, setSheet] = useState<'approve' | 'paid' | null>(null);
  const [payout, setPayout] = useState<'Payroll' | 'Direct'>('Payroll');
  const [notes, setNotes] = useState('');
  const [paidOn, setPaidOn] = useState(todayIso());
  const [reference, setReference] = useState('');
  const c = q.data?.claim;
  const reviewable = c?.status === 'Submitted' || c?.status === 'ManagerApproved';

  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}
      footer={reviewable ? (
        <Row gap={spacing.sm}>
          <View style={{ flex: 1 }}><Button title="Reject" kind="danger" full onPress={async () => {
            const r = await confirm({ title: 'Reject this claim?', confirm: 'Reject', danger: true, input: { placeholder: 'Reason (required)', required: true } });
            if (typeof r === 'string') await run(() => reject.mutateAsync({ id: Number(id), notes: r }), 'Claim rejected.');
          }} /></View>
          <View style={{ flex: 1 }}><Button title="Approve" kind="success" full onPress={() => setSheet('approve')} /></View>
        </Row>
      ) : c?.status === 'Approved' && c.payout === 'Direct' ? <Button title="Mark as paid" icon="checkmark-done" full onPress={() => setSheet('paid')} /> : undefined}>
      {q.isLoading ? <LoadingCards count={2} /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !c ? null : (
        <View style={{ width: '100%', maxWidth: 680, alignSelf: 'center' }}>
          <Card>
            <Row style={{ justifyContent: 'space-between' }} align="flex-start">
              <View style={{ flex: 1 }}><T v="title">{c.title}</T><T v="small" muted>{c.employeeName} ({c.employeeCode}) · {formatDate(toIsoDate(new Date(c.submittedAtUtc)))}</T></View>
              <Pill label={humanize(c.status)} tone={statusTone(c.status)} />
            </Row>
            <T v="display" style={{ marginTop: spacing.md }}>{money(c.total)}</T>
            {c.status === 'Submitted' ? <T v="small" muted>Not yet approved by the manager — you can still decide.</T> : null}
            {c.managerDecisionBy ? <T v="small" muted>Manager: {c.managerDecisionBy}</T> : null}
            {c.decidedBy ? <T v="small" muted>Finance: {c.decidedBy}{c.payout ? ` · ${c.payout === 'Payroll' ? 'with salary' : 'direct payment'}` : ''}</T> : null}
            {c.decisionNotes ? <T v="small">“{c.decisionNotes}”</T> : null}
            {c.paidOn ? <T v="small" muted>Paid {formatDate(c.paidOn)}{c.paymentReference ? ` · ref ${c.paymentReference}` : ''}</T> : null}
          </Card>
          <SectionTitle>Items</SectionTitle>
          <Card padded={false}>
            {q.data!.items.map((i, n) => (
              <ListRow key={i.id} title={`${i.category} · ${money(i.amount)}`} subtitle={`${formatDate(i.date)} · ${i.description}`}
                right={i.hasReceipt ? <T v="small">Receipt</T> : undefined}
                onPress={i.hasReceipt ? () => run(() => openFile(`/api/v1/hr/expenses/receipt/${i.id}`, 'image/jpeg')) : undefined} last={n === q.data!.items.length - 1} />
            ))}
          </Card>
        </View>
      )}
      {sheet === 'approve' ? (
        <Sheet title="Approve claim" onClose={() => setSheet(null)}>
          <Chips label="Pay it" options={[{ value: 'Payroll', label: 'With next salary' }, { value: 'Direct', label: 'Direct transfer' }]} value={payout} onChange={(v) => setPayout(v as typeof payout)} />
          <Field label="Note (optional)" value={notes} onChangeText={setNotes} maxLength={500} />
          <Button title="Approve" kind="success" full loading={approve.isPending} onPress={async () => {
            if (await run(() => approve.mutateAsync({ id: Number(id), payout, notes: notes.trim() || null }), payout === 'Payroll' ? 'Approved — reimbursed with the next payroll.' : 'Approved for direct payment.') !== undefined) setSheet(null);
          }} />
          <Button title="Cancel" kind="ghost" full onPress={() => setSheet(null)} />
        </Sheet>
      ) : sheet === 'paid' ? (
        <Sheet title="Record the payment" onClose={() => setSheet(null)}>
          <DateField required label="Paid on" value={paidOn} onChange={setPaidOn} />
          <Field required label="Payment reference (UTR / cheque no.)" value={reference} onChangeText={setReference} maxLength={100} autoCapitalize="characters" />
          <Button title="Mark as paid" full loading={paid.isPending} disabled={!reference.trim()} onPress={async () => {
            if (await run(() => paid.mutateAsync({ id: Number(id), paidOn, reference: reference.trim() }), 'Marked as paid.') !== undefined) setSheet(null);
          }} />
          <Button title="Cancel" kind="ghost" full onPress={() => setSheet(null)} />
        </Sheet>
      ) : null}
    </Screen>
  );
}
