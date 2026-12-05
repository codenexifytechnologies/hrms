import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { DateField } from '@/components/DateField';
import { useFeedback } from '@/components/Feedback';
import { Sheet } from '@/components/Sheet';
import { Button, Card, ErrorView, Field, LoadingCards, Pill, Row, Screen, SectionTitle, T } from '@/components/ui';
import { parseAmount, useRun } from '@/components/useRun';
import { openFile } from '@/lib/files';
import { formatDate, humanize, money, todayIso } from '@/lib/format';
import { useDeskAdvance, useDeskBook, useDeskComplete, useDeskDecide, useHrTrip } from '@/lib/hrQueries';
import { statusTone } from '@/lib/tones';
import { spacing } from '@/theme/theme';

function Line({ label, value }: { label: string; value: string | null | undefined }) {
  return value ? <View style={{ marginBottom: spacing.sm }}><T v="caption" muted>{label.toUpperCase()}</T><T>{value}</T></View> : null;
}

/** Travel desk view of a trip: decide, record the booking and advance, close the trip. */
export default function DeskTrip() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useHrTrip(Number(id));
  const decide = useDeskDecide();
  const book = useDeskBook();
  const advance = useDeskAdvance();
  const complete = useDeskComplete();
  const run = useRun();
  const { confirm } = useFeedback();
  const [sheet, setSheet] = useState<'book' | 'advance' | null>(null);
  const [details, setDetails] = useState('');
  const [cost, setCost] = useState('');
  const [amount, setAmount] = useState('');
  const [paidOn, setPaidOn] = useState(todayIso());
  const t = q.data;

  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}
      footer={t?.canDecide ? (
        <Row gap={spacing.sm}>
          <View style={{ flex: 1 }}><Button title="Reject" kind="danger" full onPress={async () => {
            const note = await confirm({ title: 'Reject this trip?', confirm: 'Reject', danger: true, input: { placeholder: 'Reason (required)', required: true } });
            if (typeof note === 'string') await run(() => decide.mutateAsync({ id: Number(id), approve: false, note }), 'Rejected.');
          }} /></View>
          <View style={{ flex: 1 }}><Button title="Approve" kind="success" full loading={decide.isPending} onPress={() => run(() => decide.mutateAsync({ id: Number(id), approve: true }), 'Approved.')} /></View>
        </Row>
      ) : undefined}>
      {q.isLoading ? <LoadingCards count={2} /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !t ? null : (
        <View style={{ width: '100%', maxWidth: 680, alignSelf: 'center' }}>
          <Card>
            <Row style={{ justifyContent: 'space-between' }} align="flex-start">
              <View style={{ flex: 1 }}><T v="title">{t.fromCity} → {t.toCity}</T><T v="small" muted>{t.employeeName} ({t.employeeCode}) · {humanize(t.mode)}{t.needsAccommodation ? ' · hotel' : ''}</T></View>
              <Pill label={humanize(t.status)} tone={statusTone(t.status)} />
            </Row>
            <T style={{ marginTop: spacing.md }}>{formatDate(t.departOn, { weekday: true })}{t.returnOn ? ` – ${formatDate(t.returnOn, { weekday: true })}` : ' (one way)'}</T>
          </Card>
          <SectionTitle>Details</SectionTitle>
          <Card>
            <Line label="Purpose" value={t.purpose} />
            <Line label="Estimated cost" value={t.estimatedCost != null ? money(t.estimatedCost) : null} />
            <Line label="Advance requested" value={t.advanceRequested != null ? money(t.advanceRequested) : null} />
            <Line label="Advance paid" value={t.advancePaid != null ? `${money(t.advancePaid)}${t.advancePaidOn ? ` on ${formatDate(t.advancePaidOn)}` : ''}` : null} />
            <Line label="Notes" value={t.notes} />
            <Line label="Approver" value={t.approver} />
            <Line label="Decision" value={t.decidedBy ? `${t.decidedBy}${t.decisionNote ? ` — “${t.decisionNote}”` : ''}` : null} />
            <Line label="Booking" value={t.bookingDetails ? `${t.bookingDetails}${t.bookedCost != null ? ` · ${money(t.bookedCost)}` : ''}${t.bookedBy ? ` · by ${t.bookedBy}` : ''}` : null} />
          </Card>
          <View style={{ gap: spacing.sm, marginTop: spacing.lg }}>
            {t.hasTicket ? <Button title="Open ticket" kind="secondary" icon="document-outline" full onPress={() => run(() => openFile(`/api/v1/hr/travel/${t.id}/ticket`))} /> : null}
            {t.canBook ? <Button title={t.bookingDetails ? 'Update booking' : 'Record booking'} icon="ticket-outline" full onPress={() => { setDetails(t.bookingDetails ?? ''); setCost(t.bookedCost != null ? String(t.bookedCost) : ''); setSheet('book'); }} /> : null}
            {(t.status === 'Approved' || t.status === 'Booked') ? <Button title="Record advance paid" kind="secondary" icon="cash-outline" full onPress={() => { setAmount(t.advanceRequested ? String(t.advanceRequested) : ''); setSheet('advance'); }} /> : null}
            {t.status === 'Booked' ? <Button title="Close trip" kind="ghost" full loading={complete.isPending} onPress={async () => {
              if (await confirm({ title: 'Close this trip?', message: 'The employee will be asked to claim their expenses.', confirm: 'Close trip' })) await run(() => complete.mutateAsync(t.id), 'Trip closed.');
            }} /> : null}
            <T v="caption" muted center>Attaching ticket files is done on the website.</T>
          </View>
        </View>
      )}
      {sheet === 'book' && t ? (
        <Sheet title="Booking" onClose={() => setSheet(null)}>
          <Field required label="Details (PNR, flight/train, hotel…)" value={details} onChangeText={setDetails} multiline numberOfLines={4} maxLength={2000} style={{ minHeight: 100, textAlignVertical: 'top' }} />
          <Field label="Cost (₹, optional)" value={cost} onChangeText={setCost} keyboardType="numeric" />
          <Button title="Save booking" full loading={book.isPending} disabled={!details.trim()} onPress={async () => {
            if (await run(() => book.mutateAsync({ id: t.id, details: details.trim(), bookedCost: parseAmount(cost) }), 'Booking saved. The employee has been notified.') !== undefined) setSheet(null);
          }} />
          <Button title="Cancel" kind="ghost" full onPress={() => setSheet(null)} />
        </Sheet>
      ) : sheet === 'advance' && t ? (
        <Sheet title="Advance paid" onClose={() => setSheet(null)}>
          <Field required label="Amount (₹)" value={amount} onChangeText={setAmount} keyboardType="numeric" />
          <DateField required label="Paid on" value={paidOn} onChange={setPaidOn} />
          <Button title="Record advance" full loading={advance.isPending} disabled={!parseAmount(amount)} onPress={async () => {
            if (await run(() => advance.mutateAsync({ id: t.id, amount: parseAmount(amount) ?? 0, paidOn }), 'Advance recorded.') !== undefined) setSheet(null);
          }} />
          <Button title="Cancel" kind="ghost" full onPress={() => setSheet(null)} />
        </Sheet>
      ) : null}
    </Screen>
  );
}
