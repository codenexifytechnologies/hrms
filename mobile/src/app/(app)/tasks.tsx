import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useFeedback } from '@/components/Feedback';
import { Card, Empty, ErrorView, LoadingCards, Row, Screen, Segmented, T } from '@/components/ui';
import { formatDate, todayIso } from '@/lib/format';
import { useTasks, useToggleTask } from '@/lib/queries';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

export default function Tasks() {
  const { colors } = useTheme();
  const [done, setDone] = useState(false);
  const q = useTasks(done);
  const toggle = useToggleTask();
  const { toast } = useFeedback();
  const today = todayIso();

  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      <View style={{ maxWidth: 360, marginBottom: spacing.lg }}>
        <Segmented value={done ? 'all' : 'open'} onChange={(v) => setDone(v === 'all')} options={[{ value: 'open', label: 'To do' }, { value: 'all', label: 'Include done' }]} />
      </View>
      {q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : (q.data ?? []).length === 0 ? (
        <Empty icon="checkbox-outline" title={done ? 'No tasks yet' : 'Nothing to do'} message="Tasks from your company’s automation rules appear here." />
      ) : (
        <View style={{ gap: spacing.sm }}>
          {q.data!.map((t) => {
            const overdue = !t.isDone && !!t.dueOn && t.dueOn < today;
            return (
              <Card key={t.id}>
                <Row gap={spacing.md} align="flex-start">
                  <Pressable onPress={() => toggle.mutate(t.id, { onSuccess: () => toast(t.isDone ? 'Task reopened.' : 'Task done.'), onError: (e) => toast(e.message, 'error') })}
                    hitSlop={10} accessibilityRole="checkbox" accessibilityState={{ checked: t.isDone }} accessibilityLabel={t.title}>
                    <Ionicons name={t.isDone ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={t.isDone ? colors.success : colors.textMuted} />
                  </Pressable>
                  <View style={{ flex: 1 }}>
                    <T v="bodyStrong" style={t.isDone ? { textDecorationLine: 'line-through', color: colors.textMuted } : undefined}>{t.title}</T>
                    {t.details ? <T v="small" muted>{t.details}</T> : null}
                    <Row gap={spacing.md} wrap style={{ marginTop: 4 }}>
                      {t.employeeName ? <T v="caption" muted>👤 {t.employeeName}</T> : null}
                      {t.dueOn ? <T v="caption" color={overdue ? colors.danger : colors.textMuted}>Due {formatDate(t.dueOn)}{overdue ? ' · overdue' : ''}</T> : null}
                    </Row>
                  </View>
                </Row>
              </Card>
            );
          })}
        </View>
      )}
    </Screen>
  );
}
