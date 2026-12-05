import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Button, Card, ErrorView, Field, LoadingCards, Pill, Row, Screen, T } from '@/components/ui';
import { useRun } from '@/components/useRun';
import { formatDate, humanize } from '@/lib/format';
import { useFeedbackThread, useReplyFeedback } from '@/lib/hrQueries';
import { statusTone } from '@/lib/tones';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

/** An anonymous thread: read and reply (the sender sees it with their private code), or close it. */
export default function FeedbackThreadScreen() {
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useFeedbackThread(Number(id));
  const reply = useReplyFeedback();
  const run = useRun();
  const [body, setBody] = useState('');
  const t = q.data;
  const send = async (close: boolean) => {
    if (await run(() => reply.mutateAsync({ id: Number(id), body: body.trim(), close }), close ? 'Conversation closed.' : 'Reply sent.') !== undefined) setBody('');
  };
  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      {q.isLoading ? <LoadingCards count={2} /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !t ? null : (
        <View style={{ width: '100%', maxWidth: 680, alignSelf: 'center', gap: spacing.sm }}>
          <Row style={{ justifyContent: 'space-between' }} align="flex-start">
            <View style={{ flex: 1 }}><T v="title">{t.subject}</T><T v="small" muted>{t.category} · {formatDate(t.createdOn)} · sender unknown</T></View>
            <Pill label={humanize(t.status)} tone={statusTone(t.status)} />
          </Row>
          {t.messages.map((m, i) => (
            <Card key={i} style={m.fromHr ? { backgroundColor: colors.accentSoft } : undefined}>
              <T v="caption" muted>{m.author.toUpperCase()} · {formatDate(m.sentOn)}</T>
              <T style={{ marginTop: 4 }}>{m.body}</T>
            </Card>
          ))}
          {t.status !== 'Closed' ? (
            <>
              <Field required label="Reply" value={body} onChangeText={setBody} multiline numberOfLines={4} maxLength={4000} style={{ minHeight: 100, textAlignVertical: 'top' }} />
              <Button title="Send reply" icon="send" full loading={reply.isPending && !reply.variables?.close} disabled={!body.trim()} onPress={() => send(false)} />
              <Button title={body.trim() ? 'Send and close' : 'Close conversation'} kind="ghost" full onPress={() => send(true)} />
            </>
          ) : <T muted center>This conversation is closed.</T>}
        </View>
      )}
    </Screen>
  );
}
