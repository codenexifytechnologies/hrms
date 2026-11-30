import { View } from 'react-native';
import { useFeedback } from '@/components/Feedback';
import { Button, Card, ListRow, Pill, SectionTitle, T } from '@/components/ui';
import { useRun } from '@/components/useRun';
import { formatDate } from '@/lib/format';
import { useCancelRegularization, useMyRegularizations } from '@/lib/queries';
import { statusTone } from '@/lib/tones';
import type { Regularization } from '@/lib/types';
import { spacing } from '@/theme/theme';

const label: Record<Regularization['status'], string> = { Pending: 'Waiting', Approved: 'Approved', Rejected: 'Not approved', Cancelled: 'Withdrawn' };

/** My recent attendance corrections and where each one stands. Hidden until the first request. */
export function MyCorrections() {
  const q = useMyRegularizations();
  const cancel = useCancelRegularization();
  const run = useRun();
  const { confirm } = useFeedback();
  const rows = (q.data ?? []).slice(0, 6);
  if (rows.length === 0) return null;
  return (
    <View>
      <SectionTitle>My corrections</SectionTitle>
      <Card padded={false}>
        {rows.map((r, i) => (
          <ListRow key={r.id} last={i === rows.length - 1}
            title={`${formatDate(r.date.slice(0, 10), { weekday: true })} · ${r.inTime ?? '—'} – ${r.outTime ?? '—'}`}
            subtitle={r.status === 'Rejected' && r.decisionNotes ? `${r.decidedBy ?? 'Manager'}: ${r.decisionNotes}` : r.decidedBy ? `${label[r.status]} by ${r.decidedBy}` : r.reason}
            right={(
              <View style={{ alignItems: 'flex-end', gap: spacing.xs }}>
                <Pill label={label[r.status]} tone={r.status === 'Cancelled' ? 'neutral' : statusTone(r.status)} />
                {r.status === 'Pending' ? (
                  <Button title="Withdraw" kind="ghost" size="sm" disabled={cancel.isPending} onPress={async () => {
                    if (await confirm({ title: 'Withdraw this correction?', confirm: 'Withdraw' })) await run(() => cancel.mutateAsync(r.id), 'Request withdrawn.');
                  }} />
                ) : null}
              </View>
            )} />
        ))}
      </Card>
      <T v="caption" muted style={{ marginTop: spacing.xs }}>To correct a day, tap it in the calendar.</T>
    </View>
  );
}
