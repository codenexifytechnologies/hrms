import { router } from 'expo-router';
import { View } from 'react-native';
import { Card, Empty, ErrorView, LoadingCards, Pill, Row, Screen, SectionTitle, T } from '@/components/ui';
import { formatDate, humanize } from '@/lib/format';
import { useReviews } from '@/lib/selfServiceQueries';
import type { ReviewRow } from '@/lib/selfServiceTypes';
import { statusTone } from '@/lib/tones';
import { spacing } from '@/theme/theme';

const label = (s: ReviewRow['status']) => (s === 'SelfReview' ? 'Self-review' : s === 'ManagerReview' ? 'With manager' : humanize(s));

/** My performance reviews, and the reviews I write as a manager. */
export default function Reviews() {
  const q = useReviews();
  const toWrite = q.data?.toWrite ?? [];
  const mine = q.data?.mine ?? [];
  const card = (r: ReviewRow, asManager: boolean) => (
    <Card key={r.id} onPress={() => router.push({ pathname: '/reviews/[id]', params: { id: String(r.id) } })}>
      <Row style={{ justifyContent: 'space-between' }} align="flex-start">
        <View style={{ flex: 1, minWidth: 0 }}>
          <T v="bodyStrong">{asManager ? r.employeeName : r.cycleName}</T>
          <T v="small" muted>{asManager ? `${r.cycleName} · due ${formatDate(r.managerDue)}` : `Self-review due ${formatDate(r.selfDue)}${r.reviewerName ? ` · reviewer ${r.reviewerName}` : ''}`}</T>
        </View>
        <Pill label={label(r.status)} tone={statusTone(r.status)} />
      </Row>
    </Card>
  );
  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      {q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !toWrite.length && !mine.length ? (
        <Empty icon="clipboard-outline" title="No reviews yet" message="When HR starts a review cycle, your review appears here." />
      ) : (
        <View style={{ width: '100%', maxWidth: 760, alignSelf: 'center' }}>
          {toWrite.length ? <><T v="heading">To write for your team</T><View style={{ gap: spacing.sm, marginTop: spacing.sm }}>{toWrite.map((r) => card(r, true))}</View></> : null}
          {mine.length ? <><SectionTitle>My reviews</SectionTitle><View style={{ gap: spacing.sm }}>{mine.map((r) => card(r, false))}</View></> : null}
        </View>
      )}
    </Screen>
  );
}
