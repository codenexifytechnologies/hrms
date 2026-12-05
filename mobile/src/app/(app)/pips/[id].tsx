import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Chips } from '@/components/Choice';
import { DateField } from '@/components/DateField';
import { useFeedback } from '@/components/Feedback';
import { Sheet } from '@/components/Sheet';
import { Button, Card, ErrorView, Field, LoadingCards, Pill, Row, Screen, SectionTitle, T } from '@/components/ui';
import { useRun } from '@/components/useRun';
import { addDays, formatDate, humanize, timeAgo } from '@/lib/format';
import type { PipDetail, PipObjectiveStatus, PipProgress, PipStatus } from '@/lib/managerTypes';
import { useAcknowledgePip, useClosePip, useExtendPip, usePip, usePipCheckIn, useSetPipObjective, useStartPip } from '@/lib/managerQueries';
import { statusTone } from '@/lib/tones';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

const progressLabels: { value: PipProgress; label: string }[] = [{ value: 'OnTrack', label: 'On track' }, { value: 'SomeConcerns', label: 'Some concerns' }, { value: 'OffTrack', label: 'Off track' }];
const objectiveLabels: { value: PipObjectiveStatus; label: string }[] = [{ value: 'Open', label: 'Open' }, { value: 'Met', label: 'Met' }, { value: 'NotMet', label: 'Not met' }];
const outcomes: { value: PipStatus; label: string }[] = [{ value: 'Passed', label: 'Passed' }, { value: 'NotPassed', label: 'Not passed' }, { value: 'Cancelled', label: 'Cancel plan' }];

type SheetKind = 'check' | 'extend' | 'close' | null;

function Sheets({ p, kind, onClose }: { p: PipDetail; kind: SheetKind; onClose: () => void }) {
  const check = usePipCheckIn();
  const extend = useExtendPip();
  const close = useClosePip();
  const run = useRun();
  const [progress, setProgress] = useState<PipProgress>('OnTrack');
  const [note, setNote] = useState('');
  const [newEnd, setNewEnd] = useState(addDays(p.endsOn, 14));
  const [outcome, setOutcome] = useState<PipStatus>('Passed');
  if (!kind) return null;
  const done = (r: unknown) => { if (r !== undefined) onClose(); };
  if (kind === 'check') return (
    <Sheet title="Add a check-in" onClose={onClose}>
      <Chips label="Progress" options={progressLabels} value={progress} onChange={setProgress} />
      <Field required label="Note" value={note} onChangeText={setNote} multiline numberOfLines={4} maxLength={2000} style={{ minHeight: 100, textAlignVertical: 'top' }} />
      <Button title="Add check-in" full loading={check.isPending} disabled={!note.trim()} onPress={async () => done(await run(() => check.mutateAsync({ id: p.id, progress, note: note.trim() }), 'Check-in added.'))} />
      <Button title="Cancel" kind="ghost" full onPress={onClose} />
    </Sheet>
  );
  if (kind === 'extend') return (
    <Sheet title="Extend the plan" onClose={onClose}>
      <DateField required label="New end date" value={newEnd} onChange={setNewEnd} min={addDays(p.endsOn, 1)} />
      <Field required label="Reason" value={note} onChangeText={setNote} multiline numberOfLines={3} maxLength={1000} style={{ minHeight: 80, textAlignVertical: 'top' }} />
      <Button title="Extend" full loading={extend.isPending} disabled={!note.trim()} onPress={async () => done(await run(() => extend.mutateAsync({ id: p.id, newEnd, reason: note.trim() }), 'Plan extended.'))} />
      <Button title="Cancel" kind="ghost" full onPress={onClose} />
    </Sheet>
  );
  return (
    <Sheet title="Record the outcome" onClose={onClose}>
      <Chips label="Outcome" options={outcomes} value={outcome} onChange={setOutcome} />
      <Field required label="Note" value={note} onChangeText={setNote} multiline numberOfLines={4} maxLength={2000} style={{ minHeight: 100, textAlignVertical: 'top' }} />
      <Button title="Save outcome" kind={outcome === 'NotPassed' || outcome === 'Cancelled' ? 'danger' : 'primary'} full loading={close.isPending} disabled={!note.trim()}
        onPress={async () => done(await run(() => close.mutateAsync({ id: p.id, outcome, note: note.trim() }), outcome === 'Cancelled' ? 'Plan cancelled.' : 'Outcome recorded.'))} />
      <Button title="Cancel" kind="ghost" full onPress={onClose} />
    </Sheet>
  );
}

/** An improvement plan: concerns, objectives, support and check-ins; managers and HR update it, the employee acknowledges. */
export default function Pip() {
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = usePip(Number(id));
  const start = useStartPip();
  const ack = useAcknowledgePip();
  const setObjective = useSetPipObjective();
  const run = useRun();
  const { confirm } = useFeedback();
  const [sheet, setSheet] = useState<SheetKind>(null);
  const p = q.data;
  const active = p?.status === 'Active';

  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}
      footer={p?.canAcknowledge ? (
        <Button title="Acknowledge plan" icon="checkmark-done" size="lg" full loading={ack.isPending} onPress={async () => {
          const text = await confirm({ title: 'Acknowledge this plan?', message: 'This confirms you’ve read it. You can add a comment.', confirm: 'Acknowledge', input: { placeholder: 'Comment (optional)' } });
          if (text !== null) await run(() => ack.mutateAsync({ id: Number(id), text: typeof text === 'string' ? text : '' }), 'Thank you. Your acknowledgement is recorded.');
        }} />
      ) : p?.canManage && active ? <Button title="Add check-in" icon="add" size="lg" full onPress={() => setSheet('check')} /> : undefined}>
      {q.isLoading ? <LoadingCards count={2} /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !p ? null : (
        <View style={{ width: '100%', maxWidth: 760, alignSelf: 'center' }}>
          <Row style={{ justifyContent: 'space-between' }} align="flex-start">
            <View style={{ flex: 1 }}>
              <T v="title">{p.isEmployee ? 'My improvement plan' : p.employeeName}</T>
              <T v="small" muted>{formatDate(p.startsOn)} – {formatDate(p.endsOn)}{p.managerName ? ` · manager ${p.managerName}` : ''}{p.extensions ? ` · extended ${p.extensions}×` : ''}</T>
            </View>
            <Pill label={p.status === 'NotPassed' ? 'Not passed' : humanize(p.status)} tone={statusTone(p.status === 'Active' ? 'Open' : p.status === 'Passed' ? 'Completed' : p.status === 'NotPassed' ? 'Rejected' : p.status)} />
          </Row>
          {p.status === 'Draft' ? <T v="small" color={colors.warning} style={{ marginTop: spacing.sm }}>Draft — {p.employeeName} can’t see it until HR starts it.</T> : null}
          {p.acknowledgedAtUtc ? <T v="small" muted style={{ marginTop: spacing.sm }}>Acknowledged {timeAgo(p.acknowledgedAtUtc)}{p.employeeComment ? `: “${p.employeeComment}”` : ''}</T> : null}

          <SectionTitle>Concerns</SectionTitle>
          <Card><T>{p.concerns}</T></Card>
          {p.support ? <><SectionTitle>Support</SectionTitle><Card><T>{p.support}</T></Card></> : null}

          <SectionTitle>Objectives</SectionTitle>
          <View style={{ gap: spacing.sm }}>
            {p.objectives.map((o, i) => (
              <Card key={o.id}>
                <Row style={{ justifyContent: 'space-between' }} align="flex-start">
                  <T v="bodyStrong" style={{ flex: 1 }}>{i + 1}. {o.description}</T>
                  {!(p.canManage && active) ? <Pill label={o.status === 'NotMet' ? 'Not met' : o.status} tone={o.status === 'Met' ? 'success' : o.status === 'NotMet' ? 'danger' : 'neutral'} /> : null}
                </Row>
                <T v="small" muted style={{ marginTop: 2 }}>Measured by: {o.measure}</T>
                {p.canManage && active ? (
                  <View style={{ marginTop: spacing.sm }}>
                    <Chips options={objectiveLabels} value={o.status} onChange={(s) => run(() => setObjective.mutateAsync({ objectiveId: o.id, status: s }), 'Objective updated.')} />
                  </View>
                ) : null}
              </Card>
            ))}
          </View>

          <SectionTitle>Check-ins</SectionTitle>
          {p.checkIns.length === 0 ? <T muted>No check-ins yet.</T> : (
            <View style={{ gap: spacing.sm }}>
              {p.checkIns.map((c) => (
                <Card key={c.id}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Pill label={progressLabels.find((x) => x.value === c.progress)?.label ?? c.progress} tone={c.progress === 'OnTrack' ? 'success' : c.progress === 'OffTrack' ? 'danger' : 'warning'} />
                    <T v="caption" muted>{formatDate(c.onDate)} · {c.byName}</T>
                  </Row>
                  <T style={{ marginTop: spacing.sm }}>{c.note}</T>
                </Card>
              ))}
            </View>
          )}
          {p.outcomeNote ? <><SectionTitle>Outcome</SectionTitle><Card><T>{p.outcomeNote}</T>{p.closedByName ? <T v="caption" muted>— {p.closedByName}</T> : null}</Card></> : null}

          <View style={{ gap: spacing.sm, marginTop: spacing.xl }}>
            {p.canEditDraft ? <Button title="Edit draft" kind="secondary" icon="create-outline" full onPress={() => router.push({ pathname: '/pips/edit', params: { id: String(p.id) } })} /> : null}
            {p.isHr && p.status === 'Draft' ? <Button title="Start plan (share with employee)" icon="play" full loading={start.isPending} onPress={async () => {
              if (await confirm({ title: 'Start this plan?', message: `${p.employeeName} will see it and be asked to acknowledge it.`, confirm: 'Start' }))
                await run(() => start.mutateAsync(p.id), 'Plan started and shared with the employee.');
            }} /> : null}
            {p.isHr && active && p.extensions < p.maxExtensions ? <Button title="Extend" kind="secondary" icon="calendar-outline" full onPress={() => setSheet('extend')} /> : null}
            {p.canManage && (active || p.status === 'Draft') ? <Button title="Record outcome" kind="ghost" full onPress={() => setSheet('close')} /> : null}
          </View>
        </View>
      )}
      {p ? <Sheets key={sheet ?? 'none'} p={p} kind={sheet} onClose={() => setSheet(null)} /> : null}
    </Screen>
  );
}
