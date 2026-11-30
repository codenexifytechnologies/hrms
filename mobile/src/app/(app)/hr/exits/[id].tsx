import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { DateField } from '@/components/DateField';
import { useFeedback } from '@/components/Feedback';
import { Sheet } from '@/components/Sheet';
import { Button, Card, ErrorView, Field, LoadingCards, Pill, Row, Screen, SectionTitle, T } from '@/components/ui';
import { useRun } from '@/components/useRun';
import { formatDate, humanize } from '@/lib/format';
import { useApproveExit, useCompleteExit, useExit, useExitChecklist, useExitInterview, useRejectExit } from '@/lib/hrQueries';
import { statusTone } from '@/lib/tones';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

/** One exit: reason and dates; HR approves the last day, ticks the checklist, records the exit interview and completes it. */
export default function ExitScreen() {
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useExit(Number(id));
  const approve = useApproveExit();
  const reject = useRejectExit();
  const checklist = useExitChecklist();
  const interview = useExitInterview();
  const complete = useCompleteExit();
  const run = useRun();
  const { confirm } = useFeedback();
  const [approving, setApproving] = useState(false);
  const [lastDay, setLastDay] = useState<string | null>(null);
  const [notes, setNotes] = useState<string | null>(null);
  const x = q.data;
  const allDone = !!x && x.checklist.every((c) => c.isCompleted);

  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}
      footer={x?.status === 'Pending' ? (
        <Row gap={spacing.sm}>
          <View style={{ flex: 1 }}><Button title="Reject" kind="danger" full onPress={async () => {
            const r = await confirm({ title: 'Reject this exit request?', confirm: 'Reject', danger: true, input: { placeholder: 'Reason (required)', required: true } });
            if (typeof r === 'string') await run(() => reject.mutateAsync({ id: x.id, notes: r }), 'Exit request rejected.');
          }} /></View>
          <View style={{ flex: 1 }}><Button title="Approve" kind="success" full onPress={() => { setLastDay(x.requestedLastWorkingDay); setApproving(true); }} /></View>
        </Row>
      ) : x?.status === 'Approved' ? (
        <Button title="Complete exit" icon="exit-outline" full disabled={!allDone} loading={complete.isPending} onPress={async () => {
          if (await confirm({ title: `Complete ${x.employeeName}’s exit?`, message: 'Their login is disabled. This can’t be undone from the app.', confirm: 'Complete exit', danger: true }))
            await run(() => complete.mutateAsync(x.id), 'Exit completed. The login has been disabled.');
        }} />
      ) : undefined}>
      {q.isLoading ? <LoadingCards count={2} /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !x ? null : (
        <View style={{ width: '100%', maxWidth: 680, alignSelf: 'center' }}>
          <Row style={{ justifyContent: 'space-between' }} align="flex-start">
            <View style={{ flex: 1 }}>
              <T v="title">{x.employeeName}</T>
              <T v="small" muted>{[x.employeeCode, x.designation, x.department].filter(Boolean).join(' · ')} · joined {formatDate(x.dateOfJoining)}</T>
            </View>
            <Pill label={x.status === 'Approved' ? 'Serving notice' : humanize(x.status)} tone={statusTone(x.status === 'Approved' ? 'Open' : x.status)} />
          </Row>
          <Card style={{ marginTop: spacing.md }}>
            <T v="bodyStrong">{humanize(x.type)}{x.initiatedByEmployee ? ' · by the employee' : ' · by HR'}</T>
            <T v="small" muted>Requested {formatDate(x.requestedOn)} · asked for last day {formatDate(x.requestedLastWorkingDay)}</T>
            {x.approvedLastWorkingDay ? <T v="small">Approved last working day: <T v="small" style={{ fontWeight: '700' }}>{formatDate(x.approvedLastWorkingDay)}</T></T> : null}
            {x.reason ? <T style={{ marginTop: spacing.sm }}>“{x.reason}”</T> : null}
            {x.decidedBy ? <T v="caption" muted style={{ marginTop: spacing.sm }}>{x.decidedBy}{x.decisionNotes ? ` — ${x.decisionNotes}` : ''}</T> : null}
          </Card>
          {x.checklist.length ? (
            <>
              <SectionTitle>Checklist</SectionTitle>
              <Card padded={false}>
                {x.checklist.map((c, i) => (
                  <Pressable key={c.id} disabled={x.status !== 'Approved'} accessibilityRole="checkbox" accessibilityState={{ checked: c.isCompleted }}
                    onPress={() => run(() => checklist.mutateAsync({ id: x.id, itemId: c.id, completed: !c.isCompleted }), c.isCompleted ? 'Item reopened.' : 'Item completed.')}
                    style={{ flexDirection: 'row', gap: spacing.md, padding: spacing.md, borderBottomWidth: i === x.checklist.length - 1 ? 0 : 1, borderColor: colors.border }}>
                    <Ionicons name={c.isCompleted ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={c.isCompleted ? colors.success : colors.textMuted} />
                    <View style={{ flex: 1 }}>
                      <T style={c.isCompleted ? { textDecorationLine: 'line-through', color: colors.textMuted } : undefined}>{c.title}</T>
                      <T v="caption" muted>{c.owner}{c.completedBy ? ` · done by ${c.completedBy}` : ''}</T>
                    </View>
                  </Pressable>
                ))}
              </Card>
              {x.status === 'Approved' && !allDone ? <T v="caption" muted style={{ marginTop: spacing.xs }}>Finish the checklist to complete the exit.</T> : null}
            </>
          ) : null}
          {x.status === 'Approved' || x.status === 'Completed' ? (
            <>
              <SectionTitle>Exit interview</SectionTitle>
              <Field label="Notes" value={notes ?? x.exitInterviewNotes ?? ''} onChangeText={setNotes} multiline numberOfLines={5} maxLength={4000} style={{ minHeight: 120, textAlignVertical: 'top' }} />
              <Button title="Save notes" kind="secondary" full disabled={notes === null || notes === (x.exitInterviewNotes ?? '')} loading={interview.isPending}
                onPress={() => run(() => interview.mutateAsync({ id: x.id, notes: notes ?? '' }), 'Exit interview notes saved.')} />
            </>
          ) : null}
        </View>
      )}
      {approving && x && lastDay ? (
        <Sheet title="Approve exit" onClose={() => setApproving(false)}>
          <DateField label="Last working day" value={lastDay} onChange={setLastDay} />
          <Button title="Approve" kind="success" full loading={approve.isPending} onPress={async () => {
            if (await run(() => approve.mutateAsync({ id: x.id, lastWorkingDay: lastDay, notes: null }), 'Exit approved. The employee is now serving notice.') !== undefined) setApproving(false);
          }} />
          <Button title="Cancel" kind="ghost" full onPress={() => setApproving(false)} />
        </Sheet>
      ) : null}
    </Screen>
  );
}
