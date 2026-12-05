import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Chips } from '@/components/Choice';
import { DateField } from '@/components/DateField';
import { useFeedback } from '@/components/Feedback';
import { Sheet } from '@/components/Sheet';
import { Button, Card, ErrorView, Field, LoadingCards, Pill, Row, Screen, SectionTitle, T } from '@/components/ui';
import { useRun } from '@/components/useRun';
import { formatDate, humanize, isTime, todayIso } from '@/lib/format';
import {
  useAddMeetingItem, useCancelMeeting, useCompleteMeeting, useOneOnOne, useRemoveMeetingItem, useRescheduleMeeting, useSaveMeetingNotes, useToggleMeetingItem,
} from '@/lib/selfServiceQueries';
import type { MeetingItem, OneOnOneDetail } from '@/lib/selfServiceTypes';
import { statusTone } from '@/lib/tones';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

function Notes({ m }: { m: OneOnOneDetail }) {
  const save = useSaveMeetingNotes();
  const run = useRun();
  const [shared, setShared] = useState(m.sharedNotes ?? '');
  const [mine, setMine] = useState(m.myPrivateNotes ?? '');
  const dirty = shared !== (m.sharedNotes ?? '') || mine !== (m.myPrivateNotes ?? '');
  return (
    <Card>
      <Field label="Shared notes (both of you see these)" value={shared} onChangeText={setShared} multiline numberOfLines={4} maxLength={8000} style={{ minHeight: 100, textAlignVertical: 'top' }} />
      <Field label="My private notes (only you)" value={mine} onChangeText={setMine} multiline numberOfLines={3} maxLength={8000} style={{ minHeight: 80, textAlignVertical: 'top' }} />
      <Button title="Save notes" kind="secondary" full disabled={!dirty} loading={save.isPending} onPress={() => run(() => save.mutateAsync({ id: m.id, shared, mine }), 'Notes saved.')} />
    </Card>
  );
}

/** One 1:1: agenda topics, action items, shared and private notes; reschedule, cancel or mark it held. */
export default function Meeting() {
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useOneOnOne(Number(id));
  const add = useAddMeetingItem();
  const toggle = useToggleMeetingItem();
  const remove = useRemoveMeetingItem();
  const move = useRescheduleMeeting();
  const cancel = useCancelMeeting();
  const complete = useCompleteMeeting();
  const run = useRun();
  const { confirm } = useFeedback();
  const [adding, setAdding] = useState<'Agenda' | 'Action' | null>(null);
  const [text, setText] = useState('');
  const [owner, setOwner] = useState<number | null>(null);
  const [moving, setMoving] = useState(false);
  const [date, setDate] = useState(todayIso());
  const [time, setTime] = useState('10:00');
  const m = q.data;

  const item = (i: MeetingItem) => (
    <Row key={i.id} gap={spacing.md} align="flex-start" style={{ paddingVertical: spacing.sm }}>
      {i.kind === 'Action' ? (
        <Pressable onPress={() => run(() => toggle.mutateAsync(i.id))} hitSlop={8} accessibilityRole="checkbox" accessibilityState={{ checked: i.isDone }} accessibilityLabel={i.text}>
          <Ionicons name={i.isDone ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={i.isDone ? colors.success : colors.textMuted} />
        </Pressable>
      ) : <Ionicons name="chatbubble-ellipses-outline" size={20} color={colors.accent} style={{ marginTop: 2 }} />}
      <View style={{ flex: 1, minWidth: 0 }}>
        <T style={i.isDone ? { textDecorationLine: 'line-through', color: colors.textMuted } : undefined}>{i.text}</T>
        <T v="caption" muted>{[i.ownerName ? `Owner: ${i.ownerName}` : null, i.dueOn ? `due ${formatDate(i.dueOn)}` : null, `added by ${i.addedByName}`].filter(Boolean).join(' · ')}</T>
      </View>
      {m?.isOpen ? (
        <Pressable onPress={() => run(() => remove.mutateAsync(i.id))} hitSlop={8} accessibilityRole="button" accessibilityLabel="Remove">
          <Ionicons name="close" size={18} color={colors.textMuted} />
        </Pressable>
      ) : null}
    </Row>
  );

  const addItem = async () => {
    if (!adding || !text.trim() || !m) return;
    const ok = await run(() => add.mutateAsync({ id: m.id, kind: adding, text: text.trim(), ownerId: adding === 'Action' ? owner : null, dueOn: null }), adding === 'Agenda' ? 'Topic added.' : 'Action item added.');
    if (ok !== undefined) { setAdding(null); setText(''); setOwner(null); }
  };

  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}
      footer={m?.isOpen ? (
        <Button title="Mark as held" icon="checkmark-done" size="lg" full loading={complete.isPending} onPress={async () => {
          const r = await run(() => complete.mutateAsync(m.id), 'Marked as held.');
          if (r?.nextId) router.replace({ pathname: '/one-on-ones/[id]', params: { id: String(r.nextId) } });
        }} />
      ) : undefined}>
      {q.isLoading ? <LoadingCards count={2} /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !m ? null : (
        <View style={{ width: '100%', maxWidth: 760, alignSelf: 'center' }}>
          <Row style={{ justifyContent: 'space-between' }} align="flex-start">
            <View style={{ flex: 1 }}>
              <T v="title">{m.iAmManager ? m.employeeName : m.managerName}</T>
              <T muted>{formatDate(m.onDate, { weekday: true })} · {m.startsAt.slice(0, 5)} · {m.durationMinutes} min{m.repeat !== 'None' ? ` · ${humanize(m.repeat).toLowerCase()}` : ''}</T>
            </View>
            <Pill label={humanize(m.status)} tone={statusTone(m.status)} />
          </Row>
          {m.isOpen ? (
            <Row gap={spacing.sm} style={{ marginTop: spacing.md }}>
              <Button title="Reschedule" size="sm" kind="secondary" icon="time-outline" onPress={() => { setDate(m.onDate); setTime(m.startsAt.slice(0, 5)); setMoving(true); }} />
              <Button title="Cancel 1:1" size="sm" kind="ghost" onPress={async () => {
                if (await confirm({ title: 'Cancel this 1:1?', message: 'The other person will be told.', confirm: 'Cancel 1:1', cancel: 'Keep it', danger: true })) await run(() => cancel.mutateAsync(m.id), '1:1 cancelled.');
              }} />
            </Row>
          ) : null}

          {m.carriedOver.length ? <><SectionTitle>Carried over</SectionTitle><Card>{m.carriedOver.map(item)}</Card></> : null}
          <SectionTitle action={m.isOpen ? <T v="small" color={colors.accent} onPress={() => setAdding('Agenda')} accessibilityRole="link">+ Topic</T> : undefined}>Agenda</SectionTitle>
          <Card>{m.agenda.length ? m.agenda.map(item) : <T muted>No topics yet.</T>}</Card>
          <SectionTitle action={m.isOpen ? <T v="small" color={colors.accent} onPress={() => setAdding('Action')} accessibilityRole="link">+ Action</T> : undefined}>Action items</SectionTitle>
          <Card>{m.actions.length ? m.actions.map(item) : <T muted>No action items yet.</T>}</Card>
          <SectionTitle>Notes</SectionTitle>
          <Notes key={m.id} m={m} />
          <Row style={{ justifyContent: 'space-between', marginTop: spacing.lg }}>
            {m.previousId ? <Button title="Previous 1:1" kind="ghost" size="sm" icon="chevron-back" onPress={() => router.replace({ pathname: '/one-on-ones/[id]', params: { id: String(m.previousId) } })} /> : <View />}
            {m.nextId ? <Button title="Next 1:1" kind="ghost" size="sm" onPress={() => router.replace({ pathname: '/one-on-ones/[id]', params: { id: String(m.nextId) } })} /> : null}
          </Row>
        </View>
      )}
      {adding && m ? (
        <Sheet title={adding === 'Agenda' ? 'Add a topic' : 'Add an action item'} onClose={() => setAdding(null)}>
          <Field required label={adding === 'Agenda' ? 'Topic' : 'What needs doing'} value={text} onChangeText={setText} maxLength={500} autoFocus />
          {adding === 'Action' ? (
            <Chips label="Owner" options={[{ value: m.managerId, label: m.managerName }, { value: m.employeeId, label: m.employeeName }]} value={owner} onChange={setOwner} />
          ) : null}
          <Button title="Add" full loading={add.isPending} disabled={!text.trim()} onPress={addItem} />
          <Button title="Cancel" kind="ghost" full onPress={() => setAdding(null)} />
        </Sheet>
      ) : null}
      {moving && m ? (
        <Sheet title="Reschedule" onClose={() => setMoving(false)}>
          <DateField required label="Date" value={date} onChange={setDate} min={todayIso()} />
          <Field required label="Time (24-hour)" value={time} onChangeText={setTime} maxLength={5} keyboardType="numbers-and-punctuation" error={time && !isTime(time) ? 'Use HH:mm, e.g. 14:30.' : null} />
          <Button title="Move 1:1" full loading={move.isPending} disabled={!isTime(time)} onPress={async () => {
            if (await run(() => move.mutateAsync({ id: m.id, onDate: date, startsAt: `${time.trim()}:00` }), '1:1 moved. The other person has been told.') !== undefined) setMoving(false);
          }} />
          <Button title="Cancel" kind="ghost" full onPress={() => setMoving(false)} />
        </Sheet>
      ) : null}
    </Screen>
  );
}
