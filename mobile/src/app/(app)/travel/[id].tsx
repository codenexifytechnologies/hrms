import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { useFeedback } from '@/components/Feedback';
import { Button, Card, ErrorView, LoadingCards, Pill, Row, Screen, SectionTitle, T } from '@/components/ui';
import { useRun } from '@/components/useRun';
import { openFile } from '@/lib/files';
import { formatDate, humanize, money, toIsoDate } from '@/lib/format';
import { useCancelTravel, useDecideTravel, useTrip } from '@/lib/selfServiceQueries';
import { statusTone } from '@/lib/tones';
import { spacing } from '@/theme/theme';

function Line({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return <View style={{ marginBottom: spacing.sm }}><T v="caption" muted>{label.toUpperCase()}</T><T>{value}</T></View>;
}

/** One trip: details, booking and ticket; the manager approves or rejects; the traveller can cancel. */
export default function Trip() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useTrip(Number(id));
  const cancel = useCancelTravel();
  const decide = useDecideTravel();
  const run = useRun();
  const { confirm } = useFeedback();
  const t = q.data;

  const reject = async () => {
    const note = await confirm({ title: 'Reject this trip?', message: `${t?.employeeName} will see your reason.`, confirm: 'Reject', danger: true, input: { placeholder: 'Reason (required)', required: true } });
    if (typeof note === 'string' && await run(() => decide.mutateAsync({ id: Number(id), approve: false, note }), 'Rejected.')) router.back();
  };
  const approve = async () => {
    if (await run(() => decide.mutateAsync({ id: Number(id), approve: true }), 'Approved. The travel desk will book it.')) router.back();
  };
  const withdraw = async () => {
    if (await confirm({ title: 'Cancel this trip?', confirm: 'Cancel trip', cancel: 'Keep it', danger: true })) await run(() => cancel.mutateAsync(Number(id)), 'Trip cancelled.');
  };

  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}
      footer={t?.canDecide ? (
        <Row gap={spacing.sm}>
          <View style={{ flex: 1 }}><Button title="Reject" kind="danger" full onPress={reject} /></View>
          <View style={{ flex: 1 }}><Button title="Approve" kind="success" full onPress={approve} loading={decide.isPending} /></View>
        </Row>
      ) : t?.canCancel ? <Button title="Cancel trip" kind="secondary" full onPress={withdraw} loading={cancel.isPending} /> : undefined}>
      {q.isLoading ? <LoadingCards count={2} /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !t ? null : (
        <View style={{ width: '100%', maxWidth: 680, alignSelf: 'center' }}>
          <Card>
            <Row style={{ justifyContent: 'space-between' }} align="flex-start">
              <View style={{ flex: 1 }}>
                <T v="title">{t.fromCity} → {t.toCity}</T>
                <T v="small" muted>{t.employeeName} · {humanize(t.mode)}{t.needsAccommodation ? ' · hotel needed' : ''}</T>
              </View>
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
            <Line label="Decision" value={t.decidedBy ? `${t.decidedBy}${t.decidedAtUtc ? `, ${formatDate(toIsoDate(new Date(t.decidedAtUtc)))}` : ''}${t.decisionNote ? ` — “${t.decisionNote}”` : ''}` : null} />
          </Card>
          {t.bookingDetails || t.hasTicket ? (
            <>
              <SectionTitle>Booking</SectionTitle>
              <Card>
                <Line label="Booked" value={t.bookingDetails} />
                <Line label="Cost" value={t.bookedCost != null ? money(t.bookedCost) : null} />
                <Line label="By" value={t.bookedBy} />
                {t.hasTicket ? <Button title={t.ticketFileName ? `Open ticket · ${t.ticketFileName}` : 'Open ticket'} kind="secondary" icon="document-outline" full
                  onPress={() => run(() => openFile(`/api/v1/me/travel/${t.id}/ticket`))} /> : null}
              </Card>
            </>
          ) : null}
        </View>
      )}
    </Screen>
  );
}
