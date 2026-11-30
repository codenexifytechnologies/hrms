import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useFeedback } from '@/components/Feedback';
import { Card, ErrorView, LoadingCards, Pill, Row, Screen, SectionTitle, T } from '@/components/ui';
import { useRun } from '@/components/useRun';
import { formatDate, humanize, todayIso } from '@/lib/format';
import { useHrCompleteTask, useHrOnboardingPlan, useHrReopenTask } from '@/lib/hrQueries';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

/** HR view of one onboarding plan: every task, who it's for, and tick off or reopen any of them. */
export default function HrOnboardingPlan() {
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useHrOnboardingPlan(Number(id));
  const complete = useHrCompleteTask();
  const reopen = useHrReopenTask();
  const run = useRun();
  const { confirm } = useFeedback();
  const p = q.data;
  const today = todayIso();
  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      {q.isLoading ? <LoadingCards count={2} /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !p ? null : (
        <View style={{ width: '100%', maxWidth: 760, alignSelf: 'center' }}>
          <T v="title">{p.employeeName}</T>
          <T v="small" muted>{p.templateName} · joined {formatDate(p.dateOfJoining)}{p.manager ? ` · manager ${p.manager}` : ''}{p.buddy ? ` · buddy ${p.buddy}` : ''}</T>
          <SectionTitle>Tasks</SectionTitle>
          <Card padded={false}>
            {p.tasks.map((t, i) => {
              const done = !!t.completedAtUtc;
              const overdue = !done && t.dueOn < today;
              return (
                <Row key={t.id} gap={spacing.md} align="flex-start" style={{ padding: spacing.md, borderBottomWidth: i === p.tasks.length - 1 ? 0 : 1, borderColor: colors.border }}>
                  <Pressable hitSlop={8} accessibilityRole="checkbox" accessibilityState={{ checked: done }} accessibilityLabel={t.title} onPress={async () => {
                    if (done) { await run(() => reopen.mutateAsync(t.id), 'Task reopened.'); return; }
                    const note = await confirm({ title: 'Mark as done?', message: t.title, confirm: 'Done', input: { placeholder: 'Note (optional)' } });
                    if (note !== null) await run(() => complete.mutateAsync({ taskId: t.id, note: typeof note === 'string' && note.trim() ? note.trim() : null }), 'Task done.');
                  }}>
                    <Ionicons name={done ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={done ? colors.success : overdue ? colors.danger : colors.textMuted} />
                  </Pressable>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <T v="bodyStrong" style={done ? { textDecorationLine: 'line-through', color: colors.textMuted } : undefined}>{t.title}</T>
                    {t.description ? <T v="small" muted>{t.description}</T> : null}
                    <T v="caption" color={overdue ? colors.danger : colors.textMuted}>
                      Due {formatDate(t.dueOn)}{done ? ` · done by ${t.completedBy ?? '—'}` : overdue ? ' · overdue' : ''}{t.note ? ` · “${t.note}”` : ''}
                    </T>
                  </View>
                  <Pill label={humanize(t.assignee)} tone="info" />
                </Row>
              );
            })}
          </Card>
        </View>
      )}
    </Screen>
  );
}
