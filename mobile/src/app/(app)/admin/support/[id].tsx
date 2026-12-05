import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useFeedback } from '@/components/Feedback';
import { Button, Card, ErrorView, Field, LoadingCards, Pill, Row, Screen, SectionTitle, T } from '@/components/ui';
import { useRun } from '@/components/useRun';
import { useCloseTicket, useReopenTicket, useReplyTicket, useTicket } from '@/lib/adminQueries';
import { formatDate, formatTime, humanize } from '@/lib/format';
import { statusTone } from '@/lib/tones';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

/** One support ticket: the conversation with Codenexify support, reply, close or reopen. */
export default function Ticket() {
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useTicket(Number(id));
  const reply = useReplyTicket();
  const close = useCloseTicket();
  const reopen = useReopenTicket();
  const run = useRun();
  const { confirm } = useFeedback();
  const [body, setBody] = useState('');
  const t = q.data;
  const closed = t?.status === 'Closed' || t?.status === 'Resolved';

  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}
      footer={t ? (closed
        ? <Button title="Reopen ticket" kind="secondary" icon="refresh" full loading={reopen.isPending} onPress={() => run(() => reopen.mutateAsync(t.id), 'Ticket reopened.')} />
        : (
          <View style={{ gap: spacing.sm }}>
            <Field required label="Your reply" value={body} onChangeText={setBody} multiline numberOfLines={3} maxLength={4000} style={{ minHeight: 80, textAlignVertical: 'top' }} />
            <Row gap={spacing.sm}>
              <View style={{ flex: 1 }}><Button title="Close" kind="ghost" full onPress={async () => {
                if (await confirm({ title: 'Close this ticket?', message: 'You can reopen it later if the problem comes back.', confirm: 'Close ticket' }))
                  await run(() => close.mutateAsync(t.id), 'Ticket closed.');
              }} /></View>
              <View style={{ flex: 2 }}><Button title="Send reply" icon="send" full disabled={body.trim().length < 2} loading={reply.isPending} onPress={async () => {
                if (await run(() => reply.mutateAsync({ id: t.id, body: body.trim() }), 'Reply sent.') !== undefined) setBody('');
              }} /></View>
            </Row>
          </View>
        )) : undefined}>
      {q.isLoading ? <LoadingCards count={2} /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !t ? null : (
        <View style={{ width: '100%', maxWidth: 680, alignSelf: 'center' }}>
          <Row style={{ justifyContent: 'space-between' }} align="flex-start">
            <View style={{ flex: 1 }}>
              <T v="title">{t.subject}</T>
              <T v="small" muted>#{t.id} · {humanize(t.category)} · {t.priority} priority · raised by {t.raisedByName}</T>
              {t.assignedToName ? <T v="caption" muted>Handled by {t.assignedToName}</T> : null}
            </View>
            <Pill label={t.status === 'WaitingOnCustomer' ? 'Needs your reply' : humanize(t.status)} tone={t.status === 'WaitingOnCustomer' ? 'warning' : statusTone(t.status)} />
          </Row>
          <SectionTitle>Conversation</SectionTitle>
          <View style={{ gap: spacing.sm }}>
            {t.messages.map((m) => {
              const support = m.author === 'Support';
              return (
                <Card key={m.id} style={{ marginLeft: support ? 0 : spacing.xl, marginRight: support ? spacing.xl : 0, backgroundColor: support ? colors.surface : colors.accentSoft }}>
                  <T v="caption" muted>{support ? `${m.authorName} · Codenexify support` : m.authorName} · {formatDate(m.createdAtUtc)} {formatTime(m.createdAtUtc)}</T>
                  <T style={{ marginTop: 4 }}>{m.body}</T>
                </Card>
              );
            })}
          </View>
        </View>
      )}
    </Screen>
  );
}
