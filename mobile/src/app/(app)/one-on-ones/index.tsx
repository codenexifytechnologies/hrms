import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Chips, SelectField } from '@/components/Choice';
import { DateField } from '@/components/DateField';
import { Sheet } from '@/components/Sheet';
import { Avatar, Button, Card, Empty, ErrorView, Field, LoadingCards, Pill, Row, Screen, SectionTitle, T } from '@/components/ui';
import { useRun } from '@/components/useRun';
import { addDays, formatDate, humanize, isTime, todayIso } from '@/lib/format';
import { useOneOnOnes, useScheduleOneOnOne } from '@/lib/selfServiceQueries';
import type { Lookup, OneOnOneRow } from '@/lib/selfServiceTypes';
import { statusTone } from '@/lib/tones';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

const repeats = [{ value: 'None', label: 'Once' }, { value: 'Weekly', label: 'Weekly' }, { value: 'Fortnightly', label: 'Fortnightly' }, { value: 'Monthly', label: 'Monthly' }];
const durations = [15, 30, 45, 60].map((m) => ({ value: m, label: `${m} min` }));

function ScheduleSheet({ partners, onClose }: { partners: Lookup[]; onClose: () => void }) {
  const { colors } = useTheme();
  const schedule = useScheduleOneOnOne();
  const run = useRun();
  const [who, setWho] = useState<number | null>(partners.length === 1 ? partners[0].id : null);
  const [date, setDate] = useState(addDays(todayIso(), 1));
  const [time, setTime] = useState('10:00');
  const [minutes, setMinutes] = useState(30);
  const [repeat, setRepeat] = useState('None');
  const [topic, setTopic] = useState('');
  const save = async () => {
    if (!who || !isTime(time)) return;
    const r = await run(() => schedule.mutateAsync({ otherEmployeeId: who, onDate: date, startsAt: `${time.trim()}:00`, durationMinutes: minutes, repeat, firstTopic: topic.trim() || null }), '1:1 scheduled.');
    if (r) { onClose(); router.push({ pathname: '/one-on-ones/[id]', params: { id: String(r.id) } }); }
  };
  return (
    <Sheet title="Schedule a 1:1" onClose={onClose}>
      <SelectField required label="With" value={who} onChange={setWho} options={partners.map((p) => ({ value: p.id, label: p.name }))} />
      <DateField required label="Date" value={date} onChange={setDate} min={todayIso()} />
      <Field required label="Time (24-hour)" value={time} onChangeText={setTime} placeholder="10:00" keyboardType="numbers-and-punctuation" maxLength={5}
        error={time && !isTime(time) ? 'Use HH:mm, e.g. 14:30.' : null} />
      <Chips label="Length" options={durations} value={minutes} onChange={setMinutes} />
      <Chips label="Repeats" options={repeats} value={repeat} onChange={setRepeat} />
      <Field label="First agenda topic (optional)" value={topic} onChangeText={setTopic} maxLength={500} />
      <Button title="Schedule" icon="calendar" full size="lg" loading={schedule.isPending} disabled={!who || !isTime(time)} onPress={save} />
      <Button title="Cancel" kind="ghost" full onPress={onClose} />
      {partners.length === 0 ? <T v="small" color={colors.danger}>You can hold 1:1s with your manager and the people who report to you.</T> : null}
    </Sheet>
  );
}

/** My one-on-ones: with my manager, and (managers) with the people in my reporting line. */
export default function OneOnOnes() {
  const q = useOneOnOnes();
  const [open, setOpen] = useState(false);
  const d = q.data;
  const today = todayIso();
  const upcoming = (d?.meetings ?? []).filter((m) => m.status === 'Scheduled').sort((a, b) => (a.onDate + a.startsAt).localeCompare(b.onDate + b.startsAt));
  const past = (d?.meetings ?? []).filter((m) => m.status !== 'Scheduled').sort((a, b) => b.onDate.localeCompare(a.onDate)).slice(0, 20);

  const card = (m: OneOnOneRow) => {
    const other = m.managerId === d?.me ? m.employeeName : m.managerName;
    return (
      <Card key={m.id} onPress={() => router.push({ pathname: '/one-on-ones/[id]', params: { id: String(m.id) } })}>
        <Row gap={spacing.md}>
          <Avatar name={other} size={40} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <T v="bodyStrong">{other}</T>
            <T v="small" muted>{formatDate(m.onDate, { weekday: true })} · {m.startsAt.slice(0, 5)} · {m.durationMinutes} min{m.repeat !== 'None' ? ` · ${humanize(m.repeat).toLowerCase()}` : ''}</T>
          </View>
          {m.status === 'Scheduled' && m.onDate < today ? <Pill label="Overdue" tone="danger" />
            : m.openItems ? <Pill label={`${m.openItems} open`} tone="warning" /> : <Pill label={humanize(m.status)} tone={statusTone(m.status)} />}
        </Row>
      </Card>
    );
  };

  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}
      footer={d && d.partners.length ? <Button title="Schedule a 1:1" icon="add" size="lg" full onPress={() => setOpen(true)} /> : undefined}>
      {q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !d ? null : (
        <View style={{ width: '100%', maxWidth: 760, alignSelf: 'center' }}>
          {d.meetings.length === 0 ? <Empty icon="people-outline" title="No 1:1s yet" message="Regular one-on-ones with your manager or team keep work on track." /> : (
            <>
              <T v="heading">Upcoming</T>
              <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>{upcoming.length ? upcoming.map(card) : <T muted>Nothing scheduled.</T>}</View>
              {past.length ? <><SectionTitle>Past</SectionTitle><View style={{ gap: spacing.sm }}>{past.map(card)}</View></> : null}
            </>
          )}
        </View>
      )}
      {open && d ? <ScheduleSheet partners={d.partners} onClose={() => setOpen(false)} /> : null}
    </Screen>
  );
}
