import { useState } from 'react';
import { ActivityIndicator, FlatList, View } from 'react-native';
import { useFeedback } from '@/components/Feedback';
import { Avatar, Button, Card, Empty, ErrorView, LoadingCards, Pill, Row, Segmented, T } from '@/components/ui';
import { useRun } from '@/components/useRun';
import { Changes } from '@/features/profile/Changes';
import { timeAgo } from '@/lib/format';
import type { ProfileChangeRow } from '@/lib/managerTypes';
import { useDecideProfileChange, useProfileRequests } from '@/lib/managerQueries';
import { statusTone } from '@/lib/tones';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

/** HR: employees' requested corrections to their personal details — approve (details update) or reject with a reason. */
export default function ProfileRequests() {
  const { colors } = useTheme();
  const [status, setStatus] = useState('Pending');
  const q = useProfileRequests(status);
  const decide = useDecideProfileChange();
  const run = useRun();
  const { confirm } = useFeedback();
  const rows = q.data?.pages.flatMap((p) => p.items) ?? [];

  const card = (r: ProfileChangeRow) => (
    <Card>
      <Row gap={spacing.md}>
        <Avatar name={r.employeeName} size={38} />
        <View style={{ flex: 1, minWidth: 0 }}><T v="bodyStrong">{r.employeeName}</T><T v="caption" muted>{r.employeeCode} · {timeAgo(r.requestedAtUtc)}</T></View>
        <Pill label={r.status} tone={statusTone(r.status)} />
      </Row>
      <Changes row={r} />
      {r.note ? <T v="small" style={{ marginTop: spacing.sm }}>“{r.note}”</T> : null}
      {r.decidedBy ? <T v="caption" muted style={{ marginTop: spacing.sm }}>{r.decidedBy}{r.decisionNotes ? ` — ${r.decisionNotes}` : ''}</T> : null}
      {r.status === 'Pending' ? (
        <Row gap={spacing.sm} style={{ marginTop: spacing.md }}>
          <View style={{ flex: 1 }}><Button title="Reject" kind="danger" size="sm" full onPress={async () => {
            const notes = await confirm({ title: `Reject ${r.employeeName}’s request?`, message: 'They’ll see your reason.', confirm: 'Reject', danger: true, input: { placeholder: 'Reason (required)', required: true } });
            if (typeof notes === 'string') await run(() => decide.mutateAsync({ id: r.id, approve: false, notes }), 'Rejected — the employee has been told why.');
          }} /></View>
          <View style={{ flex: 1 }}><Button title="Approve" kind="success" size="sm" full onPress={() => run(() => decide.mutateAsync({ id: r.id, approve: true, notes: null }), 'Approved — the details are updated.')} /></View>
        </Row>
      ) : null}
    </Card>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <FlatList
        data={rows}
        keyExtractor={(r) => String(r.id)}
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm, width: '100%', maxWidth: 760, alignSelf: 'center' }}
        ListHeaderComponent={
          <View style={{ marginBottom: spacing.md }}>
            <Segmented value={status} onChange={setStatus} options={[{ value: 'Pending', label: 'Pending' }, { value: 'Approved', label: 'Approved' }, { value: 'Rejected', label: 'Rejected' }, { value: 'all', label: 'All' }]} />
          </View>
        }
        renderItem={({ item }) => card(item)}
        ListEmptyComponent={q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} />
          : <Empty icon="person-circle-outline" title={status === 'Pending' ? 'Nothing waiting' : 'No requests'} message={status === 'Pending' ? 'Employees’ corrections to their personal details appear here.' : undefined} />}
        onEndReached={() => q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage()}
        onEndReachedThreshold={0.4}
        ListFooterComponent={q.isFetchingNextPage ? <ActivityIndicator color={colors.accent} style={{ marginVertical: spacing.lg }} /> : undefined}
        refreshing={q.isRefetching}
        onRefresh={() => q.refetch()}
      />
    </View>
  );
}
