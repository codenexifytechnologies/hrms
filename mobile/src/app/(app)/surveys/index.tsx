import { router } from 'expo-router';
import { View } from 'react-native';
import { Card, Empty, ErrorView, IconBadge, LoadingCards, Pill, Row, Screen, T } from '@/components/ui';
import { formatDate, toIsoDate } from '@/lib/format';
import { useSurveys } from '@/lib/selfServiceQueries';
import { spacing } from '@/theme/theme';

/** Open surveys I haven't answered yet. */
export default function Surveys() {
  const q = useSurveys();
  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      {q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : (q.data ?? []).length === 0 ? (
        <Empty icon="clipboard-outline" title="No surveys right now" message="When HR asks for your views, the survey appears here." />
      ) : (
        <View style={{ gap: spacing.sm }}>
          {q.data!.map((s) => (
            <Card key={s.id} onPress={() => router.push({ pathname: '/surveys/[id]', params: { id: String(s.id) } })}>
              <Row gap={spacing.md}>
                <IconBadge icon="clipboard-outline" tone="info" />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T v="bodyStrong">{s.title}</T>
                  <T v="small" muted>{s.questionCount} question{s.questionCount === 1 ? '' : 's'}{s.closesAtUtc ? ` · closes ${formatDate(toIsoDate(new Date(s.closesAtUtc)), { year: false })}` : ''}</T>
                </View>
                {s.isAnonymous ? <Pill label="Anonymous" tone="success" icon="eye-off-outline" /> : null}
              </Row>
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}
