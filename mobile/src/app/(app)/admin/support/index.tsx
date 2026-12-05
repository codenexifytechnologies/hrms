import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, View } from 'react-native';
import { Chips, SelectField } from '@/components/Choice';
import { Sheet } from '@/components/Sheet';
import { Button, Card, Empty, ErrorView, Field, LoadingCards, Pill, Row, T } from '@/components/ui';
import { useRun } from '@/components/useRun';
import { useRaiseTicket, useTickets } from '@/lib/adminQueries';
import { humanize, timeAgo } from '@/lib/format';
import { statusTone } from '@/lib/tones';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

const filters = [{ value: 'open', label: 'Open' }, { value: 'all', label: 'All' }];
const categories = ['General', 'Technical', 'Billing', 'Payroll', 'Account', 'FeatureRequest'].map((v) => ({ value: v, label: humanize(v) }));
const priorities = ['Low', 'Normal', 'High', 'Urgent'].map((v) => ({ value: v, label: v }));

/** Support tickets with Codenexify: raise one, follow the conversation. */
export default function Support() {
  const { colors } = useTheme();
  const [filter, setFilter] = useState('open');
  const q = useTickets(filter === 'open');
  const rows = q.data?.pages.flatMap((p) => p.items) ?? [];
  const raise = useRaiseTicket();
  const run = useRun();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ subject: '', category: 'General', priority: 'Normal', body: '' });
  const valid = form.subject.trim().length >= 5 && form.body.trim().length >= 10;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <FlatList
        style={{ flex: 1 }}
        data={rows}
        keyExtractor={(x) => String(x.id)}
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm, width: '100%', maxWidth: 760, alignSelf: 'center' }}
        ListHeaderComponent={(
          <Row style={{ justifyContent: 'space-between' }}>
            <Chips options={filters} value={filter} onChange={setFilter} />
            <Button title="New ticket" size="sm" icon="add" onPress={() => setOpen(true)} />
          </Row>
        )}
        renderItem={({ item: x }) => (
          <Card onPress={() => router.push({ pathname: '/admin/support/[id]', params: { id: String(x.id) } })}>
            <Row gap={spacing.md} align="flex-start">
              <View style={{ flex: 1, minWidth: 0 }}>
                <T v="bodyStrong" numberOfLines={2}>{x.subject}</T>
                <T v="small" muted>#{x.id} · {humanize(x.category)} · {x.priority} priority</T>
                <T v="caption" muted>{x.raisedByName} · updated {timeAgo(x.lastActivityAtUtc)}</T>
              </View>
              <Pill label={x.status === 'WaitingOnCustomer' ? 'Needs your reply' : humanize(x.status)}
                tone={x.status === 'WaitingOnCustomer' ? 'warning' : statusTone(x.status)} />
            </Row>
          </Card>
        )}
        ListEmptyComponent={q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} />
          : <Empty icon="help-buoy-outline" title={filter === 'open' ? 'No open tickets' : 'No tickets yet'} message="Raise a ticket if something isn’t working." />}
        onEndReached={() => q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage()}
        onEndReachedThreshold={0.4}
        ListFooterComponent={q.isFetchingNextPage ? <ActivityIndicator color={colors.accent} style={{ marginVertical: spacing.lg }} /> : undefined}
        refreshing={q.isRefetching}
        onRefresh={() => q.refetch()}
      />
      {open ? (
        <Sheet title="New support ticket" onClose={() => setOpen(false)}>
          <Field required label="Subject" value={form.subject} onChangeText={(subject) => setForm({ ...form, subject })} maxLength={200} placeholder="What’s the problem?" />
          <SelectField label="Category" options={categories} value={form.category} onChange={(category) => setForm({ ...form, category })} />
          <SelectField label="Priority" options={priorities} value={form.priority} onChange={(priority) => setForm({ ...form, priority })} />
          <Field required label="Describe the problem" value={form.body} onChangeText={(body) => setForm({ ...form, body })} multiline numberOfLines={6} maxLength={4000}
            hint="At least 10 characters" style={{ minHeight: 120, textAlignVertical: 'top' }} />
          <Button title="Raise ticket" full disabled={!valid} loading={raise.isPending} onPress={async () => {
            const r = await run(() => raise.mutateAsync({ ...form, subject: form.subject.trim(), body: form.body.trim() }), 'Ticket raised. Our support team will reply here.');
            if (r) {
              setOpen(false);
              setForm({ subject: '', category: 'General', priority: 'Normal', body: '' });
              router.push({ pathname: '/admin/support/[id]', params: { id: String(r.id) } });
            }
          }} />
        </Sheet>
      ) : null}
    </View>
  );
}
