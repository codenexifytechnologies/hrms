import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { View } from 'react-native';
import { Chips } from '@/components/Choice';
import { Button, Card, Field, Pill, Row, Screen, Segmented, T } from '@/components/ui';
import { useRun } from '@/components/useRun';
import { formatDate, humanize } from '@/lib/format';
import { useFeedbackCategories, useOpenAnonymousFeedback, useSendAnonymousFeedback } from '@/lib/selfServiceQueries';
import type { AnonymousThread } from '@/lib/selfServiceTypes';
import { statusTone } from '@/lib/tones';
import { radius, spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

/**
 * Anonymous feedback to HR. Nothing identifies the sender: the only way back to the conversation is the private code
 * shown once after sending (the app does not keep it).
 */
export default function AnonymousFeedback() {
  const { colors } = useTheme();
  const cats = useFeedbackCategories();
  const send = useSendAnonymousFeedback();
  const open = useOpenAnonymousFeedback();
  const run = useRun();
  const [tab, setTab] = useState<'new' | 'open'>('new');
  const [category, setCategory] = useState('Workplace');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [code, setCode] = useState<string | null>(null);
  const [lookup, setLookup] = useState('');
  const [reply, setReply] = useState('');
  const [thread, setThread] = useState<AnonymousThread | null>(null);

  const submit = async () => {
    const r = await run(() => send.mutateAsync({ category, subject: subject.trim(), body: body.trim() }));
    if (r) { setCode(r.code); setSubject(''); setBody(''); }
  };
  const openThread = async (withReply: boolean) => {
    const r = await run(() => open.mutateAsync({ code: lookup.trim(), reply: withReply ? reply.trim() : null }), withReply ? 'Message sent anonymously.' : undefined);
    if (r) { setThread(r); if (withReply) setReply(''); }
  };

  return (
    <Screen>
      <View style={{ width: '100%', maxWidth: 680, alignSelf: 'center' }}>
        <View style={{ marginBottom: spacing.lg }}>
          <Segmented value={tab} onChange={(v) => { setTab(v); setThread(null); }} options={[{ value: 'new', label: 'Send feedback' }, { value: 'open', label: 'I have a code' }]} />
        </View>

        {tab === 'new' && code ? (
          <Card>
            <Row gap={spacing.sm}><Ionicons name="checkmark-circle" size={22} color={colors.success} /><T v="heading">Sent anonymously</T></Row>
            <T style={{ marginTop: spacing.sm }}>Keep this code. It’s the only way to read HR’s reply or add more — nobody, including HR, can look it up for you.</T>
            <View style={{ marginVertical: spacing.lg, padding: spacing.lg, borderRadius: radius.md, backgroundColor: colors.accentSoft, alignItems: 'center' }}>
              <T v="title" color={colors.accent} style={{ letterSpacing: 2 }}>{code}</T>
            </View>
            <Button title="Copy code" icon="copy-outline" kind="secondary" full onPress={() => run(() => Clipboard.setStringAsync(code), 'Code copied.')} />
            <View style={{ height: spacing.sm }} />
            <Button title="Send another" kind="ghost" full onPress={() => setCode(null)} />
          </Card>
        ) : tab === 'new' ? (
          <>
            <Card style={{ marginBottom: spacing.md }}>
              <Row gap={spacing.sm} align="flex-start">
                <Ionicons name="eye-off-outline" size={20} color={colors.success} />
                <T v="small" style={{ flex: 1 }}>Your name isn’t recorded. Avoid details that would identify you if you want to stay anonymous.</T>
              </Row>
            </Card>
            <Chips label="About" options={(cats.data ?? ['Workplace']).map((c) => ({ value: c, label: c }))} value={category} onChange={setCategory} />
            <Field required label="Subject" value={subject} onChangeText={setSubject} maxLength={150} />
            <Field required label="What would you like HR to know?" value={body} onChangeText={setBody} multiline numberOfLines={6} maxLength={4000}
              style={{ minHeight: 140, textAlignVertical: 'top' }} hint={`${body.length}/4000 · at least 10 characters`} />
            <Button title="Send anonymously" icon="send" size="lg" full loading={send.isPending} disabled={!subject.trim() || body.trim().length < 10} onPress={submit} />
          </>
        ) : (
          <>
            <Field required label="Your private code" value={lookup} onChangeText={setLookup} autoCapitalize="characters" autoCorrect={false} placeholder="XXXX-XXXX-XXXX" />
            <Button title="Open" kind="secondary" full loading={open.isPending && !reply} disabled={!lookup.trim()} onPress={() => openThread(false)} />
            {thread ? (
              <View style={{ marginTop: spacing.lg, gap: spacing.sm }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <View style={{ flex: 1 }}><T v="heading">{thread.subject}</T><T v="small" muted>{thread.category} · {formatDate(thread.createdOn)}</T></View>
                  <Pill label={humanize(thread.status)} tone={statusTone(thread.status)} />
                </Row>
                {thread.messages.map((m, i) => (
                  <Card key={i} style={m.fromHr ? { backgroundColor: colors.accentSoft } : undefined}>
                    <T v="caption" muted>{m.author.toUpperCase()} · {formatDate(m.sentOn)}</T>
                    <T style={{ marginTop: 4 }}>{m.body}</T>
                  </Card>
                ))}
                {thread.status !== 'Closed' ? (
                  <>
                    <Field required label="Reply anonymously" value={reply} onChangeText={setReply} multiline numberOfLines={3} maxLength={4000} style={{ minHeight: 80, textAlignVertical: 'top' }} />
                    <Button title="Send reply" icon="send" full loading={open.isPending && !!reply} disabled={!reply.trim()} onPress={() => openThread(true)} />
                  </>
                ) : <T v="small" muted center>HR has closed this conversation.</T>}
              </View>
            ) : null}
          </>
        )}
      </View>
    </Screen>
  );
}
