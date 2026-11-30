import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useFeedback } from '@/components/Feedback';
import { Button, Card, ErrorView, Field, LoadingCards, Pill, Row, Screen, SectionTitle, T } from '@/components/ui';
import { useRun } from '@/components/useRun';
import { formatDate, humanize } from '@/lib/format';
import { useAcknowledgeReview, useReview, useSaveManagerReview, useSaveSelfReview, type AnswerInput } from '@/lib/selfServiceQueries';
import type { ReviewAnswer, ReviewDetail } from '@/lib/selfServiceTypes';
import { statusTone } from '@/lib/tones';
import { radius, spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

/** 1–5 with the cycle's own labels ("Meets expectations"…). */
function Rating({ labels, value, onChange, disabled }: { labels: string[]; value: number | null; onChange?: (v: number) => void; disabled?: boolean }) {
  const { colors } = useTheme();
  return (
    <View>
      <Row gap={6}>
        {[1, 2, 3, 4, 5].map((n) => {
          const on = value === n;
          return (
            <Pressable key={n} disabled={disabled} onPress={() => onChange?.(n)} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${n}, ${labels[n - 1] ?? ''}`}
              style={{ flex: 1, height: 42, borderRadius: radius.md, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center',
                borderColor: on ? colors.accent : colors.border, backgroundColor: on ? colors.accent : colors.surface, opacity: disabled && !on ? 0.6 : 1 }}>
              <T v="bodyStrong" color={on ? '#FFFFFF' : colors.text}>{n}</T>
            </Pressable>
          );
        })}
      </Row>
      {value ? <T v="caption" color={colors.accent} style={{ marginTop: 4 }}>{labels[value - 1]}</T> : null}
    </View>
  );
}

const byQuestion = (answers: ReviewAnswer[]) => Object.fromEntries(answers.map((a) => [a.questionId, a]));

function Form({ r }: { r: ReviewDetail }) {
  const { colors } = useTheme();
  const saveSelf = useSaveSelfReview();
  const saveManager = useSaveManagerReview();
  const ack = useAcknowledgeReview();
  const run = useRun();
  const { confirm } = useFeedback();
  const editing: 'self' | 'manager' | null = r.canEditSelf ? 'self' : r.canEditManager ? 'manager' : null;
  const selfMap = byQuestion(r.selfAnswers);
  const mgrMap = byQuestion(r.managerAnswers);
  const [answers, setAnswers] = useState<Record<number, AnswerInput>>(() => Object.fromEntries(r.questions.map((q) => {
    const a = (editing === 'manager' ? mgrMap : selfMap)[q.id];
    return [q.id, { questionId: q.id, rating: a?.rating ?? null, text: a?.text ?? null }];
  })));
  const [overall, setOverall] = useState<number | null>(r.rating);
  const visible = r.questions.filter((q) => editing === 'self' ? q.audience !== 'ManagerOnly' : editing === 'manager' ? q.audience !== 'SelfOnly' : true);
  const missing = editing ? visible.filter((q) => q.required && (q.type === 'Rating' ? !answers[q.id]?.rating : !answers[q.id]?.text?.trim())) : [];

  const save = async (submit: boolean) => {
    const list = visible.map((q) => answers[q.id]);
    if (submit && (missing.length || (editing === 'manager' && !overall))) return;
    if (submit && !(await confirm({ title: 'Submit the review?', message: editing === 'self' ? 'It goes to your manager and can’t be changed after.' : 'You won’t be able to change it after.', confirm: 'Submit' }))) return;
    const ok = editing === 'self'
      ? await run(() => saveSelf.mutateAsync({ id: r.id, answers: list, submit }), submit ? 'Self-review submitted to your manager.' : 'Draft saved.')
      : await run(() => saveManager.mutateAsync({ id: r.id, answers: list, overallRating: overall, submit }), submit ? 'Review submitted.' : 'Draft saved.');
    if (ok !== undefined && submit) router.back();
  };

  return (
    <>
      {r.questions.map((q, n) => {
        if (editing && !visible.includes(q)) return null;
        const s = selfMap[q.id]; const m = mgrMap[q.id];
        return (
          <Card key={q.id} style={{ marginBottom: spacing.md }}>
            <T v="bodyStrong" style={{ marginBottom: spacing.sm }}>{n + 1}. {q.text}{q.required ? '' : ' (optional)'}</T>
            {editing ? (
              q.type === 'Rating'
                ? <Rating labels={r.labels} value={answers[q.id]?.rating ?? null} onChange={(v) => setAnswers((a) => ({ ...a, [q.id]: { ...a[q.id], rating: v } }))} />
                : <Field label={editing === 'self' ? 'Your answer' : 'Your comments'} value={answers[q.id]?.text ?? ''} multiline numberOfLines={4} maxLength={4000}
                    onChangeText={(t) => setAnswers((a) => ({ ...a, [q.id]: { ...a[q.id], text: t } }))} style={{ minHeight: 100, textAlignVertical: 'top' }} />
            ) : null}
            {editing === 'manager' && r.showSelf && s ? (
              <View style={{ marginTop: spacing.sm }}><T v="caption" muted>{r.employeeName.toUpperCase()} SAID</T><T v="small">{s.rating ? `${s.rating} · ${r.labels[s.rating - 1]}` : ''}{s.text ? `${s.rating ? ' — ' : ''}${s.text}` : ''}</T></View>
            ) : null}
            {!editing ? (
              <View style={{ gap: spacing.sm }}>
                {r.showSelf && s ? <View><T v="caption" muted>SELF</T>{s.rating ? <Rating labels={r.labels} value={s.rating} disabled /> : null}{s.text ? <T v="small">{s.text}</T> : null}</View> : null}
                {r.showManager && m ? <View><T v="caption" muted>MANAGER</T>{m.rating ? <Rating labels={r.labels} value={m.rating} disabled /> : null}{m.text ? <T v="small">{m.text}</T> : null}</View> : null}
                {!(r.showSelf && s) && !(r.showManager && m) ? <T v="small" muted>Not answered yet.</T> : null}
              </View>
            ) : null}
          </Card>
        );
      })}
      {editing === 'manager' ? (
        <Card style={{ marginBottom: spacing.md }}>
          <T v="bodyStrong" style={{ marginBottom: spacing.sm }}>Overall rating</T>
          <Rating labels={r.labels} value={overall} onChange={setOverall} />
        </Card>
      ) : null}
      {editing ? (
        <View style={{ gap: spacing.sm }}>
          {missing.length ? <T v="small" color={colors.danger} center>{missing.length} required question{missing.length === 1 ? '' : 's'} still to answer.</T> : null}
          <Button title="Submit" icon="send" size="lg" full disabled={!!missing.length || (editing === 'manager' && !overall)} loading={(saveSelf.isPending || saveManager.isPending)} onPress={() => save(true)} />
          <Button title="Save draft" kind="secondary" full onPress={() => save(false)} />
        </View>
      ) : r.canAcknowledge ? (
        <Button title="Acknowledge review" icon="checkmark-done" size="lg" full loading={ack.isPending} onPress={async () => {
          const comment = await confirm({ title: 'Acknowledge this review?', message: 'You can add a comment for your manager and HR.', confirm: 'Acknowledge', input: { placeholder: 'Comment (optional)' } });
          if (comment !== null) await run(() => ack.mutateAsync({ id: r.id, comment: typeof comment === 'string' ? comment : '' }), 'Thanks, your acknowledgement is recorded.');
        }} />
      ) : null}
    </>
  );
}

/** A performance review: the self-review, the manager's review, and (once released) the outcome. */
export default function Review() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useReview(Number(id));
  const r = q.data;
  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      {q.isLoading ? <LoadingCards count={2} /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !r ? null : (
        <View style={{ width: '100%', maxWidth: 760, alignSelf: 'center' }}>
          <Row style={{ justifyContent: 'space-between' }} align="flex-start">
            <View style={{ flex: 1 }}>
              <T v="title">{r.isReviewer && !r.isEmployee ? r.employeeName : r.cycle.name}</T>
              <T v="small" muted>{r.cycle.name} · {formatDate(r.cycle.periodStart)} – {formatDate(r.cycle.periodEnd)}{r.reviewerName ? ` · reviewer ${r.reviewerName}` : ''}</T>
            </View>
            <Pill label={humanize(r.status)} tone={statusTone(r.status)} />
          </Row>
          {r.rating && r.showManager ? (
            <Card style={{ marginTop: spacing.md }}>
              <T v="caption" muted>OVERALL RATING</T>
              <T v="title">{r.rating} · {r.labels[r.rating - 1]}</T>
              {r.adjustmentNote ? <T v="small" muted>{r.adjustmentNote}</T> : null}
            </Card>
          ) : null}
          {r.employeeComment ? <Card style={{ marginTop: spacing.md }}><T v="caption" muted>EMPLOYEE’S COMMENT</T><T>{r.employeeComment}</T></Card> : null}
          <SectionTitle>Questions</SectionTitle>
          <Form key={`${r.id}-${r.status}`} r={r} />
          {r.goals.length ? (
            <>
              <SectionTitle>Goals in this period</SectionTitle>
              <Card padded={false}>
                {r.goals.map((g, i) => (
                  <Row key={g.id} style={{ padding: spacing.md, justifyContent: 'space-between', borderBottomWidth: i === r.goals.length - 1 ? 0 : 1, borderColor: '#0000' }}>
                    <T style={{ flex: 1 }} numberOfLines={2}>{g.title}</T><T v="bodyStrong">{Math.round(g.progress)}%</T>
                  </Row>
                ))}
              </Card>
            </>
          ) : null}
          {r.values.length ? (
            <>
              <SectionTitle>Recognised for</SectionTitle>
              <Row gap={spacing.xs} wrap>{r.values.map((v) => <Pill key={v.value} label={`${v.value} × ${v.count}`} tone="accent" />)}</Row>
            </>
          ) : null}
        </View>
      )}
    </Screen>
  );
}
