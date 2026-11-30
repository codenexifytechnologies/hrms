import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';
import { useFeedback } from '@/components/Feedback';
import { Card, Empty, ErrorView, LoadingCards, Pill, Row, Screen, T } from '@/components/ui';
import { useRun } from '@/components/useRun';
import { formatDate, humanize } from '@/lib/format';
import { useCompleteOnboardingTask, useOnboarding } from '@/lib/selfServiceQueries';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

/** Onboarding tasks I must do: as a new joiner, as their manager, or as their buddy. */
export default function Onboarding() {
  const { colors } = useTheme();
  const q = useOnboarding();
  const complete = useCompleteOnboardingTask();
  const run = useRun();
  const { confirm } = useFeedback();

  const done = async (taskId: number, title: string) => {
    const note = await confirm({ title: 'Mark as done?', message: title, confirm: 'Done', input: { placeholder: 'Note (optional)' } });
    if (note === null) return;
    await run(() => complete.mutateAsync({ taskId, note: typeof note === 'string' && note.trim() ? note.trim() : null }), 'Task done.');
  };

  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      {q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : (q.data ?? []).length === 0 ? (
        <Empty icon="person-add-outline" title="No onboarding tasks" message="Tasks for new joiners (yours, or people you manage or buddy) appear here." />
      ) : (
        <View style={{ gap: spacing.sm }}>
          {q.data!.map((t) => (
            <Card key={t.taskId} onPress={() => done(t.taskId, t.title)}>
              <Row gap={spacing.md} align="flex-start">
                <Ionicons name="ellipse-outline" size={24} color={t.overdue ? colors.danger : colors.textMuted} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T v="bodyStrong">{t.title}</T>
                  {t.description ? <T v="small" muted>{t.description}</T> : null}
                  <T v="caption" color={t.overdue ? colors.danger : colors.textMuted} style={{ marginTop: 4 }}>
                    {t.forMe ? 'Your onboarding' : `For ${t.for}`} · due {formatDate(t.dueOn)}{t.overdue ? ' · overdue' : ''}
                  </T>
                </View>
                <Pill label={humanize(t.assignee)} tone="info" />
              </Row>
            </Card>
          ))}
          <T v="caption" muted center style={{ marginTop: spacing.sm }}>Tap a task when it’s done.</T>
        </View>
      )}
    </Screen>
  );
}
