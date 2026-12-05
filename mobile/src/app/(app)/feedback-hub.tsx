import { useState } from 'react';
import { View } from 'react-native';
import { Chips, SelectField } from '@/components/Choice';
import { Sheet } from '@/components/Sheet';
import { Avatar, Button, Card, Empty, ErrorView, Field, LoadingCards, Pill, Row, Screen, Segmented, T } from '@/components/ui';
import { useRun } from '@/components/useRun';
import { formatDate, timeAgo } from '@/lib/format';
import { useDeclineFeedback, useFeedbackHub, useGiveFeedback, useRequestFeedback, type FeedbackVisibility } from '@/lib/selfServiceQueries';
import type { FeedbackAsk, FeedbackHub, FeedbackRow } from '@/lib/selfServiceTypes';
import { statusTone } from '@/lib/tones';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

type Tab = 'received' | 'given' | 'requests' | 'team';
const visibilities: { value: FeedbackVisibility; label: string; hint: string }[] = [
  { value: 'PersonAndManagers', label: 'Them and their managers', hint: 'Usual choice' },
  { value: 'Private', label: 'Only them', hint: 'Not shown to managers' },
  { value: 'ManagersOnly', label: 'Only their managers', hint: 'They won’t see it' },
];

function GiveSheet({ hub, answer, onClose }: { hub: FeedbackHub; answer: FeedbackAsk | null; onClose: () => void }) {
  const give = useGiveFeedback();
  const run = useRun();
  const [about, setAbout] = useState<number | null>(answer?.aboutId ?? null);
  const [tone, setTone] = useState<'Appreciation' | 'Suggestion'>('Appreciation');
  const [visibility, setVisibility] = useState<FeedbackVisibility>('PersonAndManagers');
  const [body, setBody] = useState('');
  const people = hub.colleagues.filter((c) => c.id !== hub.me);
  const send = async () => {
    if (!about) return;
    const ok = await run(() => give.mutateAsync({ aboutEmployeeId: about, tone, visibility, body: body.trim(), requestId: answer?.requestId ?? null }),
      visibility === 'ManagersOnly' ? 'Sent to their managers.' : 'Feedback sent.');
    if (ok !== undefined) onClose();
  };
  return (
    <Sheet title={answer ? `Feedback for ${answer.requestedByName}` : 'Give feedback'} onClose={onClose}>
      {answer ? <Card style={{ marginBottom: spacing.md }}><T v="caption" muted>THEY ASKED{answer.aboutId !== answer.requestedById ? ` ABOUT ${answer.aboutName.toUpperCase()}` : ''}</T><T>{answer.question}</T></Card>
        : <SelectField required label="About" value={about} onChange={setAbout} options={people.map((p) => ({ value: p.id, label: p.name }))} placeholder="Choose a colleague" />}
      <Segmented value={tone} onChange={setTone} options={[{ value: 'Appreciation', label: 'Appreciation' }, { value: 'Suggestion', label: 'Suggestion' }]} />
      <View style={{ height: spacing.md }} />
      <Chips label="Who can read it" options={visibilities} value={visibility} onChange={setVisibility} />
      <Field required label="Feedback" value={body} onChangeText={setBody} multiline numberOfLines={5} maxLength={2000} style={{ minHeight: 120, textAlignVertical: 'top' }}
        hint={`${body.length}/2000 · at least 10 characters`} placeholder="What did they do, and what was the effect?" />
      <Button title="Send" icon="send" full size="lg" loading={give.isPending} disabled={!about || body.trim().length < 10} onPress={send} />
      <Button title="Cancel" kind="ghost" full onPress={onClose} />
    </Sheet>
  );
}

function RequestSheet({ hub, onClose }: { hub: FeedbackHub; onClose: () => void }) {
  const ask = useRequestFeedback();
  const run = useRun();
  const [about, setAbout] = useState<number>(hub.me);
  const [recipients, setRecipients] = useState<number[]>([]);
  const [question, setQuestion] = useState('What should I keep doing, and what could I do better?');
  const people = hub.colleagues.filter((c) => c.id !== hub.me);
  const send = async () => {
    const ok = await run(() => ask.mutateAsync({ aboutEmployeeId: about, recipientIds: recipients, question: question.trim(), dueOn: null }), 'Request sent. You’ll be notified as answers come in.');
    if (ok !== undefined) onClose();
  };
  return (
    <Sheet title="Ask for feedback" onClose={onClose}>
      {hub.team.length ? (
        <SelectField label="Feedback about" value={about} onChange={setAbout}
          options={[{ value: hub.me, label: 'Me' }, ...hub.team.map((t) => ({ value: t.id, label: t.name, hint: 'Your team' }))]} />
      ) : null}
      <SelectField required label="Ask" multi value={recipients} placeholder="Choose people"
        onChange={(id) => setRecipients((r) => (r.includes(id) ? r.filter((x) => x !== id) : [...r, id]))}
        options={people.filter((p) => p.id !== about).map((p) => ({ value: p.id, label: p.name }))} />
      <Field required label="Question" value={question} onChangeText={setQuestion} multiline numberOfLines={3} maxLength={500} style={{ minHeight: 70, textAlignVertical: 'top' }} />
      <Button title={`Send to ${recipients.length || '…'}`} icon="send" full size="lg" loading={ask.isPending} disabled={!recipients.length || question.trim().length < 5} onPress={send} />
      <Button title="Cancel" kind="ghost" full onPress={onClose} />
    </Sheet>
  );
}

/** Continuous feedback: what I received and gave, requests to answer, and (managers) feedback about my team. */
export default function FeedbackHubScreen() {
  const { colors } = useTheme();
  const q = useFeedbackHub();
  const decline = useDeclineFeedback();
  const run = useRun();
  const [tab, setTab] = useState<Tab>('received');
  const [giving, setGiving] = useState<{ answer: FeedbackAsk | null } | null>(null);
  const [asking, setAsking] = useState(false);
  const h = q.data;

  const note = (f: FeedbackRow, show: 'author' | 'about' | 'both') => (
    <Card key={f.id}>
      <Row gap={spacing.md} align="flex-start">
        <Avatar name={show === 'about' ? f.aboutName : f.authorName} size={38} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T v="bodyStrong">{show === 'author' ? f.authorName : show === 'about' ? `To ${f.aboutName}` : `${f.authorName} → ${f.aboutName}`}</T>
          <T v="caption" muted>{timeAgo(f.atUtc)}{f.visibility === 'ManagersOnly' ? ' · managers only' : f.visibility === 'Private' ? ' · private' : ''}</T>
        </View>
        <Pill label={f.tone} tone={f.tone === 'Appreciation' ? 'success' : 'info'} />
      </Row>
      {f.question ? <T v="small" muted style={{ marginTop: spacing.sm }}>Q: {f.question}</T> : null}
      <T style={{ marginTop: spacing.sm }}>{f.body}</T>
    </Card>
  );

  const tabs = [
    { value: 'received' as Tab, label: 'Received' }, { value: 'given' as Tab, label: 'Given' },
    { value: 'requests' as Tab, label: 'Requests', count: h?.toAnswer.length || undefined },
    ...(h?.team.length ? [{ value: 'team' as Tab, label: 'My team' }] : []),
  ];

  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}
      footer={h ? (
        <Row gap={spacing.sm}>
          <View style={{ flex: 1 }}><Button title="Give feedback" icon="chatbubble-ellipses-outline" full onPress={() => setGiving({ answer: null })} /></View>
          <View style={{ flex: 1 }}><Button title="Ask for feedback" kind="secondary" icon="help-circle-outline" full onPress={() => setAsking(true)} /></View>
        </Row>
      ) : undefined}>
      {q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !h ? null : (
        <View style={{ width: '100%', maxWidth: 760, alignSelf: 'center' }}>
          <View style={{ marginBottom: spacing.lg }}><Segmented value={tab} onChange={setTab} options={tabs} /></View>
          {tab === 'received' ? (h.received.length ? <View style={{ gap: spacing.sm }}>{h.received.map((f) => note(f, 'author'))}</View>
            : <Empty icon="chatbubbles-outline" title="No feedback yet" message="Ask colleagues what you do well and what to improve." />) : null}
          {tab === 'given' ? (h.given.length ? <View style={{ gap: spacing.sm }}>{h.given.map((f) => note(f, 'about'))}</View>
            : <Empty icon="chatbubble-outline" title="You haven’t given feedback yet" message="A quick note of thanks goes a long way." />) : null}
          {tab === 'team' ? (h.aboutTeam.length ? <View style={{ gap: spacing.sm }}>{h.aboutTeam.map((f) => note(f, 'both'))}</View>
            : <Empty icon="people-outline" title="No feedback about your team yet" />) : null}
          {tab === 'requests' ? (
            <View style={{ gap: spacing.sm }}>
              <T v="heading">To answer</T>
              {h.toAnswer.length === 0 ? <T muted>Nobody is waiting on you.</T> : h.toAnswer.map((a) => (
                <Card key={a.recipientRowId}>
                  <T v="bodyStrong">{a.requestedByName}{a.aboutId !== a.requestedById ? ` · about ${a.aboutName}` : ''}</T>
                  <T style={{ marginTop: 4 }}>{a.question}</T>
                  {a.dueOn ? <T v="caption" muted>Reply by {formatDate(a.dueOn)}</T> : null}
                  <Row gap={spacing.sm} style={{ marginTop: spacing.md }}>
                    <Button title="Answer" size="sm" onPress={() => setGiving({ answer: a })} />
                    <Button title="Decline" size="sm" kind="ghost" onPress={() => run(() => decline.mutateAsync(a.recipientRowId), 'Request declined.')} />
                  </Row>
                </Card>
              ))}
              <T v="heading" style={{ marginTop: spacing.lg }}>I asked</T>
              {h.myRequests.length === 0 ? <T muted>You haven’t asked for feedback yet.</T> : h.myRequests.map((r) => (
                <Card key={r.id}>
                  <T v="bodyStrong">{r.aboutId === h.me ? 'About me' : `About ${r.aboutName}`}</T>
                  <T v="small" muted>{r.question}</T>
                  <Row gap={spacing.xs} wrap style={{ marginTop: spacing.sm }}>
                    {r.recipients.map((x) => <Pill key={x.name} label={`${x.name.split(' ')[0]} · ${x.status}`} tone={statusTone(x.status)} />)}
                  </Row>
                </Card>
              ))}
            </View>
          ) : null}
          <T v="caption" color={colors.textMuted} center style={{ marginTop: spacing.lg }}>Feedback marked “only their managers” is never shown to the person.</T>
        </View>
      )}
      {h && giving ? <GiveSheet hub={h} answer={giving.answer} onClose={() => setGiving(null)} /> : null}
      {h && asking ? <RequestSheet hub={h} onClose={() => setAsking(false)} /> : null}
    </Screen>
  );
}
