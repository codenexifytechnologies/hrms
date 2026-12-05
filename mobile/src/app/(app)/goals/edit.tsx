import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Chips, SelectField } from '@/components/Choice';
import { DateField } from '@/components/DateField';
import { Button, ErrorView, Field, LoadingCards, Screen, T } from '@/components/ui';
import { useRun } from '@/components/useRun';
import { useGoal, useGoalForm, useSaveGoal, type GoalInput } from '@/lib/selfServiceQueries';
import type { GoalDetail, GoalForm } from '@/lib/selfServiceTypes';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

function Form({ form, goal }: { form: GoalForm; goal: GoalDetail | null }) {
  const { colors } = useTheme();
  const save = useSaveGoal();
  const run = useRun();
  const [v, setV] = useState<GoalInput>(() => goal ? {
    title: goal.title, description: goal.description, level: goal.level, departmentId: goal.departmentId, ownerEmployeeId: goal.ownerId,
    parentGoalId: goal.parentGoalId, startsOn: goal.startsOn, dueOn: goal.dueOn,
  } : {
    title: '', description: null, level: 'Individual', departmentId: null, ownerEmployeeId: form.me, parentGoalId: null, startsOn: form.defaultStart, dueOn: form.defaultDue,
  });
  const set = (p: Partial<GoalInput>) => setV((x) => ({ ...x, ...p }));
  const levels = [{ value: 'Individual', label: 'Individual' }, ...(form.isHr ? [{ value: 'Department', label: 'Department' }, { value: 'Company', label: 'Company' }] : [])];
  const problem = !v.title.trim() ? 'Give the goal a title.' : v.dueOn < v.startsOn ? 'The due date is before the start date.'
    : v.level === 'Individual' && !v.ownerEmployeeId ? 'Choose whose goal it is.' : v.level === 'Department' && !v.departmentId ? 'Choose the department.' : null;

  const submit = async () => {
    if (problem) return;
    const r = await run(() => save.mutateAsync({ id: goal?.id ?? null, goal: { ...v, title: v.title.trim(), description: v.description?.trim() || null,
      ownerEmployeeId: v.level === 'Individual' ? v.ownerEmployeeId : null, departmentId: v.level === 'Department' ? v.departmentId : null } }), 'Goal saved.');
    if (r) router.replace({ pathname: '/goals/[id]', params: { id: String(r.id) } });
  };

  return (
    <Screen footer={
      <View style={{ gap: spacing.xs }}>
        {problem && v.title ? <T v="small" color={colors.danger} center>{problem}</T> : null}
        <Button title={goal ? 'Save goal' : 'Create goal'} icon="checkmark" size="lg" full loading={save.isPending} disabled={!!problem} onPress={submit} />
      </View>
    }>
      <View style={{ width: '100%', maxWidth: 680, alignSelf: 'center' }}>
        <Field required label="Goal" value={v.title} onChangeText={(t) => set({ title: t })} maxLength={200} placeholder="e.g. Launch the customer portal" />
        <Field label="Description (optional)" value={v.description ?? ''} onChangeText={(t) => set({ description: t })} multiline numberOfLines={3} maxLength={2000}
          style={{ minHeight: 80, textAlignVertical: 'top' }} />
        {levels.length > 1 ? <Chips label="Level" options={levels} value={v.level} onChange={(l) => set({ level: l as GoalInput['level'] })} /> : null}
        {v.level === 'Individual' && form.owners.length > 1 ? (
          <SelectField required label="Whose goal" value={v.ownerEmployeeId} onChange={(id) => set({ ownerEmployeeId: id })}
            options={form.owners.map((o) => ({ value: o.id, label: o.id === form.me ? `${o.name} (me)` : o.name }))} />
        ) : null}
        {v.level === 'Department' ? (
          <SelectField required label="Department" value={v.departmentId} onChange={(id) => set({ departmentId: id })} options={form.departments.map((d) => ({ value: d.id, label: d.name }))} />
        ) : null}
        {form.parents.length ? (
          <SelectField label="Supports (optional)" value={v.parentGoalId ?? -1} onChange={(id) => set({ parentGoalId: id === -1 ? null : id })}
            options={[{ value: -1, label: 'No parent goal' }, ...form.parents.filter((p) => p.id !== goal?.id).map((p) => ({ value: p.id, label: p.title, hint: p.level === 'Company' ? 'Company' : p.departmentName ?? 'Department' }))]} />
        ) : null}
        <DateField required label="Start" value={v.startsOn} onChange={(d) => set({ startsOn: d })} />
        <DateField required label="Due" value={v.dueOn} onChange={(d) => set({ dueOn: d })} min={v.startsOn} />
      </View>
    </Screen>
  );
}

/** Create a goal, or edit one (?id=). */
export default function EditGoal() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const form = useGoalForm();
  const editing = !!id;
  const goal = useGoal(Number(id ?? 0), editing);
  if (form.isLoading || (editing && goal.isLoading)) return <Screen><LoadingCards count={2} /></Screen>;
  if (form.isError) return <Screen><ErrorView error={form.error} onRetry={() => form.refetch()} /></Screen>;
  if (editing && goal.isError) return <Screen><ErrorView error={goal.error} onRetry={() => goal.refetch()} /></Screen>;
  return <Form form={form.data!} goal={editing ? goal.data ?? null : null} />;
}
