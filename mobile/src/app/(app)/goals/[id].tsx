import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Chips } from '@/components/Choice';
import { useFeedback } from '@/components/Feedback';
import { Sheet } from '@/components/Sheet';
import { Button, Card, ErrorView, Field, LoadingCards, Pill, Row, Screen, SectionTitle, T } from '@/components/ui';
import { parseAmount, useRun } from '@/components/useRun';
import { GoalCard, ProgressBar } from '@/features/goals/GoalCard';
import { formatDate, humanize, timeAgo } from '@/lib/format';
import { useAddKeyResult, useDeleteGoal, useGoal, useGoalCheckIn, useRemoveKeyResult } from '@/lib/selfServiceQueries';
import type { GoalDetail, GoalStatus } from '@/lib/selfServiceTypes';
import { statusTone } from '@/lib/tones';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

const statuses: { value: GoalStatus; label: string }[] = [
  { value: 'OnTrack', label: 'On track' }, { value: 'AtRisk', label: 'At risk' }, { value: 'OffTrack', label: 'Off track' },
  { value: 'Completed', label: 'Completed' }, { value: 'NotStarted', label: 'Not started' },
];
const krTypes = [{ value: 'Number', label: 'Number' }, { value: 'Percentage', label: '%' }, { value: 'Currency', label: '₹' }, { value: 'Milestone', label: 'Done / not done' }];

function CheckIn({ g, onClose }: { g: GoalDetail; onClose: () => void }) {
  const check = useGoalCheckIn();
  const run = useRun();
  const [status, setStatus] = useState<GoalStatus>(g.status === 'NotStarted' ? 'OnTrack' : g.status);
  const [values, setValues] = useState<Record<number, string>>(() => Object.fromEntries(g.keyResults.map((k) => [k.id, String(k.currentValue)])));
  const [progress, setProgress] = useState(String(Math.round(g.progress)));
  const [note, setNote] = useState('');
  const save = async () => {
    const vals = Object.fromEntries(g.keyResults.map((k) => [k.id, parseAmount(values[k.id] ?? '') ?? k.currentValue]));
    const p = parseAmount(progress);
    if (await run(() => check.mutateAsync({ goalId: g.id, values: vals, status, progress: g.keyResults.length ? null : Math.max(0, Math.min(100, p ?? 0)), note: note.trim() || null }), 'Progress updated.') !== undefined) onClose();
  };
  return (
    <Sheet title="Check in" onClose={onClose}>
      {g.keyResults.length ? g.keyResults.map((k) => k.type === 'Milestone' ? (
        <Chips key={k.id} label={k.title} options={[{ value: '0', label: 'Not done' }, { value: '1', label: 'Done' }]} value={Number(values[k.id]) >= 1 ? '1' : '0'}
          onChange={(v) => setValues((s) => ({ ...s, [k.id]: v }))} />
      ) : (
        <Field key={k.id} label={`${k.title} (target ${k.targetValue}${k.unit ? ` ${k.unit}` : ''})`} value={values[k.id]} keyboardType="numeric"
          onChangeText={(t) => setValues((s) => ({ ...s, [k.id]: t }))} />
      )) : <Field label="Progress (%)" value={progress} onChangeText={setProgress} keyboardType="numeric" maxLength={3} />}
      <Chips label="Status" options={statuses} value={status} onChange={setStatus} />
      <Field label="Note (optional)" value={note} onChangeText={setNote} multiline numberOfLines={3} maxLength={1000} style={{ minHeight: 70, textAlignVertical: 'top' }} />
      <Button title="Save check-in" full size="lg" loading={check.isPending} onPress={save} />
      <Button title="Cancel" kind="ghost" full onPress={onClose} />
    </Sheet>
  );
}

function AddKeyResult({ goalId, onClose }: { goalId: number; onClose: () => void }) {
  const add = useAddKeyResult();
  const run = useRun();
  const [title, setTitle] = useState('');
  const [type, setType] = useState('Number');
  const [start, setStart] = useState('0');
  const [target, setTarget] = useState('100');
  const [unit, setUnit] = useState('');
  const save = async () => {
    const milestone = type === 'Milestone';
    if (await run(() => add.mutateAsync({ goalId, title: title.trim(), type, startValue: milestone ? 0 : parseAmount(start) ?? 0, targetValue: milestone ? 1 : parseAmount(target) ?? 0, unit: unit.trim() || null }), 'Key result added.') !== undefined) onClose();
  };
  return (
    <Sheet title="Add a key result" onClose={onClose}>
      <Field required label="Key result" value={title} onChangeText={setTitle} maxLength={200} placeholder="e.g. Reduce average response time" autoFocus />
      <Chips label="Measured as" options={krTypes} value={type} onChange={setType} />
      {type !== 'Milestone' ? (
        <Row gap={spacing.md} align="flex-start">
          <View style={{ flex: 1 }}><Field label="Start" value={start} onChangeText={setStart} keyboardType="numeric" /></View>
          <View style={{ flex: 1 }}><Field label="Target" value={target} onChangeText={setTarget} keyboardType="numeric" /></View>
          <View style={{ flex: 1 }}><Field label="Unit" value={unit} onChangeText={setUnit} maxLength={20} placeholder="hrs" /></View>
        </Row>
      ) : null}
      <Button title="Add" full loading={add.isPending} disabled={!title.trim()} onPress={save} />
      <Button title="Cancel" kind="ghost" full onPress={onClose} />
    </Sheet>
  );
}

/** A goal: progress, key results and check-in history; owners and managers update it. */
export default function Goal() {
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useGoal(Number(id));
  const del = useDeleteGoal();
  const removeKr = useRemoveKeyResult();
  const run = useRun();
  const { confirm } = useFeedback();
  const [sheet, setSheet] = useState<'check' | 'kr' | null>(null);
  const g = q.data;

  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}
      footer={g?.canEdit && g.status !== 'Cancelled' ? <Button title="Check in" icon="trending-up" size="lg" full onPress={() => setSheet('check')} /> : undefined}>
      {q.isLoading ? <LoadingCards count={2} /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !g ? null : (
        <View style={{ width: '100%', maxWidth: 760, alignSelf: 'center' }}>
          <Row style={{ justifyContent: 'space-between' }} align="flex-start">
            <View style={{ flex: 1 }}>
              <T v="title">{g.title}</T>
              <T v="small" muted>{[g.level === 'Individual' ? g.ownerName : g.level === 'Department' ? g.departmentName : 'Company goal', `${formatDate(g.startsOn)} – ${formatDate(g.dueOn)}`].filter(Boolean).join(' · ')}</T>
            </View>
            <Pill label={humanize(g.status)} tone={statusTone(g.status)} />
          </Row>
          {g.description ? <T style={{ marginTop: spacing.md }}>{g.description}</T> : null}
          <Card style={{ marginTop: spacing.md }}>
            <Row style={{ justifyContent: 'space-between', marginBottom: spacing.sm }}><T v="bodyStrong">Progress</T><T v="heading">{Math.round(g.progress)}%</T></Row>
            <ProgressBar value={g.progress} />
          </Card>
          {g.parent ? <><SectionTitle>Supports</SectionTitle><GoalCard g={g.parent} /></> : null}

          <SectionTitle action={g.canEdit ? <T v="small" color={colors.accent} onPress={() => setSheet('kr')} accessibilityRole="link">+ Key result</T> : undefined}>Key results</SectionTitle>
          {g.keyResults.length === 0 ? <T muted>No key results — progress is updated directly at each check-in.</T> : (
            <View style={{ gap: spacing.sm }}>
              {g.keyResults.map((k) => (
                <Card key={k.id}>
                  <Row style={{ justifyContent: 'space-between' }} align="flex-start">
                    <T v="bodyStrong" style={{ flex: 1 }}>{k.title}</T>
                    {g.canEdit ? (
                      <Pressable hitSlop={8} accessibilityRole="button" accessibilityLabel={`Remove ${k.title}`} onPress={async () => {
                        if (await confirm({ title: 'Remove this key result?', confirm: 'Remove', danger: true })) await run(() => removeKr.mutateAsync(k.id), 'Key result removed.');
                      }}><Ionicons name="close" size={18} color={colors.textMuted} /></Pressable>
                    ) : null}
                  </Row>
                  <T v="caption" muted style={{ marginBottom: spacing.sm }}>
                    {k.type === 'Milestone' ? (k.currentValue >= 1 ? 'Done' : 'Not done yet') : `${k.currentValue} of ${k.targetValue}${k.unit ? ` ${k.unit}` : ''} (from ${k.startValue})`}
                  </T>
                  <ProgressBar value={k.progress} />
                </Card>
              ))}
            </View>
          )}

          {g.children.length ? <><SectionTitle>Goals supporting this</SectionTitle><View style={{ gap: spacing.sm }}>{g.children.map((c) => <GoalCard key={c.id} g={c} showOwner />)}</View></> : null}

          <SectionTitle>Check-ins</SectionTitle>
          {g.checkIns.length === 0 ? <T muted>No check-ins yet.</T> : (
            <Card padded={false}>
              {g.checkIns.map((c, i) => (
                <View key={c.id} style={{ padding: spacing.md, borderBottomWidth: i === g.checkIns.length - 1 ? 0 : 1, borderColor: colors.border }}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <T v="bodyStrong">{Math.round(c.progress)}% · {humanize(c.status)}</T>
                    <T v="caption" muted>{timeAgo(c.atUtc)}</T>
                  </Row>
                  <T v="caption" muted>{c.byName}</T>
                  {c.note ? <T v="small" style={{ marginTop: 2 }}>{c.note}</T> : null}
                </View>
              ))}
            </Card>
          )}

          {g.canEdit ? (
            <Row gap={spacing.sm} style={{ marginTop: spacing.xl }}>
              <View style={{ flex: 1 }}><Button title="Edit goal" kind="secondary" icon="create-outline" full onPress={() => router.push({ pathname: '/goals/edit', params: { id: String(g.id) } })} /></View>
              <View style={{ flex: 1 }}><Button title="Delete" kind="ghost" full onPress={async () => {
                if (await confirm({ title: 'Delete this goal?', message: 'Its key results and check-ins are deleted too.', confirm: 'Delete', danger: true })
                  && await run(() => del.mutateAsync(g.id), 'Goal deleted.') !== undefined) router.back();
              }} /></View>
            </Row>
          ) : null}
        </View>
      )}
      {g && sheet === 'check' ? <CheckIn g={g} onClose={() => setSheet(null)} /> : null}
      {g && sheet === 'kr' ? <AddKeyResult goalId={g.id} onClose={() => setSheet(null)} /> : null}
    </Screen>
  );
}
