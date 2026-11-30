import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { useFeedback } from '@/components/Feedback';
import { Button, Card, ErrorView, LoadingCards, Pill, Row, Screen, T } from '@/components/ui';
import { useRun } from '@/components/useRun';
import { ProgressBar } from '@/features/goals/GoalCard';
import { useCloseSurvey, useSurveyResults } from '@/lib/hrQueries';
import { statusTone } from '@/lib/tones';
import { spacing } from '@/theme/theme';

/** Survey results by question: averages, eNPS, answer distribution and comments (only past the minimum responses). */
export default function SurveyResultsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useSurveyResults(Number(id));
  const close = useCloseSurvey();
  const run = useRun();
  const { confirm } = useFeedback();
  const r = q.data;
  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}
      footer={r?.survey.status === 'Open' ? <Button title="Close survey" kind="secondary" full loading={close.isPending} onPress={async () => {
        if (await confirm({ title: 'Close this survey?', message: 'No more answers will be accepted.', confirm: 'Close survey' })) await run(() => close.mutateAsync(Number(id)), 'Survey closed.');
      }} /> : undefined}>
      {q.isLoading ? <LoadingCards count={2} /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !r ? null : (
        <View style={{ width: '100%', maxWidth: 760, alignSelf: 'center', gap: spacing.md }}>
          <Row style={{ justifyContent: 'space-between' }} align="flex-start">
            <View style={{ flex: 1 }}>
              <T v="title">{r.survey.title}</T>
              <T v="small" muted>{r.survey.responseCount} of {r.eligibleCount} responded{r.survey.isAnonymous ? ' · anonymous' : ''}</T>
            </View>
            <Pill label={r.survey.status} tone={statusTone(r.survey.status)} />
          </Row>
          {!r.visible || !r.questions ? (
            <Card><T>Results appear once at least {r.minResponses} people have answered, so no one can be identified from their answers.</T></Card>
          ) : r.questions.map((x, n) => {
            const max = Math.max(1, ...x.distribution.map((d) => d.count));
            return (
              <Card key={x.questionId}>
                <T v="bodyStrong">{n + 1}. {x.text}</T>
                <T v="caption" muted style={{ marginBottom: spacing.sm }}>
                  {x.answered} answered{x.average != null ? ` · average ${x.average.toFixed(1)}` : ''}{x.enps != null ? ` · eNPS ${x.enps > 0 ? '+' : ''}${x.enps}` : ''}
                </T>
                {x.distribution.map((d) => (
                  <View key={d.label} style={{ marginBottom: 6 }}>
                    <Row style={{ justifyContent: 'space-between' }}><T v="small">{d.label}</T><T v="small" muted>{d.count}</T></Row>
                    <ProgressBar value={(d.count / max) * 100} />
                  </View>
                ))}
                {x.comments.length ? <View style={{ gap: 4, marginTop: spacing.sm }}>{x.comments.slice(0, 20).map((c, i) => <T key={i} v="small">“{c}”</T>)}</View> : null}
              </Card>
            );
          })}
        </View>
      )}
    </Screen>
  );
}
