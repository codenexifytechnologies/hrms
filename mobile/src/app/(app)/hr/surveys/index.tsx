import { router } from 'expo-router';
import { View } from 'react-native';
import { Card, Empty, ErrorView, LoadingCards, Pill, Row, Screen, T } from '@/components/ui';
import { formatDate, humanize, toIsoDate } from '@/lib/format';
import { useHrSurveys } from '@/lib/hrQueries';
import { statusTone } from '@/lib/tones';
import { spacing } from '@/theme/theme';

/** HR: surveys and their response counts; open one for results. (Creating surveys is on the website.) */
export default function HrSurveys() {
  const q = useHrSurveys();
  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      {q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !(q.data ?? []).length ? (
        <Empty icon="clipboard-outline" title="No surveys yet" message="Create surveys on the website; results appear here." />
      ) : (
        <View style={{ gap: spacing.sm, width: '100%', maxWidth: 760, alignSelf: 'center' }}>
          {q.data!.map((s) => (
            <Card key={s.id} onPress={() => router.push({ pathname: '/hr/surveys/[id]', params: { id: String(s.id) } })}>
              <Row style={{ justifyContent: 'space-between' }} align="flex-start">
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T v="bodyStrong">{s.title}</T>
                  <T v="small" muted>{humanize(s.kind)} · {s.responseCount} response{s.responseCount === 1 ? '' : 's'}{s.department ? ` · ${s.department}` : ''}
                    {s.closesAtUtc ? ` · closes ${formatDate(toIsoDate(new Date(s.closesAtUtc)), { year: false })}` : ''}</T>
                </View>
                <Pill label={s.status} tone={statusTone(s.status)} />
              </Row>
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}
