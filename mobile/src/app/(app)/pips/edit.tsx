import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { SelectField } from '@/components/Choice';
import { DateField } from '@/components/DateField';
import { Button, Card, ErrorView, Field, LoadingCards, Row, Screen, T } from '@/components/ui';
import { useRun } from '@/components/useRun';
import { addDays, todayIso } from '@/lib/format';
import type { PipInput } from '@/lib/managerTypes';
import { useCreatePip, usePipForEdit, usePipForm, useSavePipDraft } from '@/lib/managerQueries';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

function Form({ id, initial, people }: { id: number | null; initial: PipInput; people: { id: number; name: string }[] }) {
  const { colors } = useTheme();
  const create = useCreatePip();
  const save = useSavePipDraft();
  const run = useRun();
  const [v, setV] = useState<PipInput>(initial);
  const set = (p: Partial<PipInput>) => setV((x) => ({ ...x, ...p }));
  const objectives = v.objectives.filter((o) => o.description?.trim() || o.measure?.trim());
  const span = days(v.startsOn, v.endsOn);
  const problem = !v.employeeId ? 'Choose who the plan is for.' : span < 14 || span > 180 ? 'A plan runs between 14 days and 6 months.'
    : v.concerns.trim().length < 30 ? 'Describe the concerns (facts and examples, at least 30 characters).'
    : !objectives.length ? 'Add at least one objective.' : objectives.some((o) => !o.description?.trim() || !o.measure?.trim()) ? 'Each objective needs what and how it’s measured.' : null;

  const submit = async () => {
    if (problem) return;
    const plan = { ...v, concerns: v.concerns.trim(), support: v.support?.trim() || null, objectives };
    if (id) {
      if (await run(() => save.mutateAsync({ id, plan }), 'Draft saved.') !== undefined) router.back();
    } else {
      const r = await run(() => create.mutateAsync(plan), 'Draft saved. HR starts it when it’s ready to share.');
      if (r) router.replace({ pathname: '/pips/[id]', params: { id: String(r.id) } });
    }
  };

  return (
    <Screen footer={
      <View style={{ gap: spacing.xs }}>
        {problem && v.concerns ? <T v="small" color={colors.danger} center>{problem}</T> : null}
        <Button title="Save draft" icon="save-outline" size="lg" full loading={create.isPending || save.isPending} disabled={!!problem} onPress={submit} />
      </View>
    }>
      <View style={{ width: '100%', maxWidth: 680, alignSelf: 'center' }}>
        <T v="small" muted style={{ marginBottom: spacing.md }}>The employee only sees the plan once HR starts it.</T>
        {id ? null : <SelectField required label="For" value={v.employeeId || null} onChange={(e) => set({ employeeId: e })} options={people.map((p) => ({ value: p.id, label: p.name }))} />}
        <DateField required label="Starts" value={v.startsOn} onChange={(d) => set({ startsOn: d })} />
        <DateField required label="Ends" value={v.endsOn} onChange={(d) => set({ endsOn: d })} min={addDays(v.startsOn, 14)} />
        <Field required label="Performance concerns (facts and examples)" value={v.concerns} onChangeText={(t) => set({ concerns: t })} multiline numberOfLines={5} maxLength={4000}
          style={{ minHeight: 120, textAlignVertical: 'top' }} hint={`${v.concerns.length}/4000`} />
        <Field label="Support the company will give (optional)" value={v.support ?? ''} onChangeText={(t) => set({ support: t })} multiline numberOfLines={3} maxLength={2000}
          style={{ minHeight: 80, textAlignVertical: 'top' }} />
        <T v="heading" style={{ marginVertical: spacing.sm }}>Objectives</T>
        {v.objectives.map((o, i) => (
          <Card key={i} style={{ marginBottom: spacing.sm }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <T v="bodyStrong">Objective {i + 1}</T>
              {v.objectives.length > 1 ? (
                <Pressable onPress={() => set({ objectives: v.objectives.filter((_, n) => n !== i) })} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Remove objective ${i + 1}`}>
                  <Ionicons name="trash-outline" size={20} color={colors.danger} />
                </Pressable>
              ) : null}
            </Row>
            <Field required label="What" value={o.description ?? ''} maxLength={1000} onChangeText={(t) => set({ objectives: v.objectives.map((x, n) => (n === i ? { ...x, description: t } : x)) })} />
            <Field required label="How success is measured" value={o.measure ?? ''} maxLength={1000} onChangeText={(t) => set({ objectives: v.objectives.map((x, n) => (n === i ? { ...x, measure: t } : x)) })} />
          </Card>
        ))}
        <Button title="Add objective" kind="ghost" icon="add" full onPress={() => set({ objectives: [...v.objectives, { description: '', measure: '' }] })} />
      </View>
    </Screen>
  );
}

/** Create an improvement plan (draft), or edit a draft (?id=). */
export default function EditPip() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const editing = !!id;
  const people = usePipForm();
  const existing = usePipForEdit(Number(id ?? 0), editing);
  if (people.isLoading || (editing && existing.isLoading)) return <Screen><LoadingCards count={2} /></Screen>;
  if (people.isError) return <Screen><ErrorView error={people.error} onRetry={() => people.refetch()} /></Screen>;
  if (editing && existing.isError) return <Screen><ErrorView error={existing.error} onRetry={() => existing.refetch()} /></Screen>;
  const initial: PipInput = editing && existing.data ? existing.data : {
    employeeId: 0, startsOn: todayIso(), endsOn: addDays(todayIso(), 60), concerns: '', support: null, objectives: [{ description: '', measure: '' }],
  };
  return <Form id={editing ? Number(id) : null} initial={initial} people={people.data?.people ?? []} />;
}
