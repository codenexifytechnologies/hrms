import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Chips } from '@/components/Choice';
import { Button, Card, ErrorView, Field, LoadingCards, Pill, Row, Screen, T } from '@/components/ui';
import { useRun } from '@/components/useRun';
import { useSubmitSurvey, useSurvey } from '@/lib/selfServiceQueries';
import type { SurveyQuestion } from '@/lib/selfServiceTypes';
import { radius, spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

/** 1–5 (rating) or 0–10 (eNPS) as a row of tappable numbers. */
function Scale({ q, value, onChange }: { q: SurveyQuestion; value: string | undefined; onChange: (v: string) => void }) {
  const { colors } = useTheme();
  const nums = q.type === 'Enps' ? Array.from({ length: 11 }, (_, i) => i) : [1, 2, 3, 4, 5];
  return (
    <View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {nums.map((n) => {
          const on = value === String(n);
          return (
            <Pressable key={n} onPress={() => onChange(String(n))} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={String(n)}
              style={{ minWidth: 44, height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5,
                borderColor: on ? colors.accent : colors.border, backgroundColor: on ? colors.accent : colors.surface }}>
              <T v="bodyStrong" color={on ? '#FFFFFF' : colors.text}>{n}</T>
            </Pressable>
          );
        })}
      </View>
      <Row style={{ justifyContent: 'space-between', marginTop: 4 }}>
        <T v="caption" muted>{q.type === 'Enps' ? 'Not at all likely' : 'Strongly disagree'}</T>
        <T v="caption" muted>{q.type === 'Enps' ? 'Extremely likely' : 'Strongly agree'}</T>
      </Row>
    </View>
  );
}

/** Answer a survey (anonymous surveys never record who answered what). */
export default function TakeSurvey() {
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useSurvey(Number(id));
  const submit = useSubmitSurvey();
  const run = useRun();
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [touched, setTouched] = useState(false);
  const s = q.data;
  const missing = s?.questions.filter((x) => x.required && !answers[x.id]?.trim()) ?? [];

  const send = async () => {
    setTouched(true);
    if (!s || missing.length) return;
    const body: Record<number, string | null> = Object.fromEntries(s.questions.map((x) => [x.id, answers[x.id]?.trim() || null]));
    if (await run(() => submit.mutateAsync({ id: s.id, answers: body }), 'Thank you — your response was recorded.')) router.back();
  };

  return (
    <Screen footer={s ? (
      <View style={{ gap: spacing.xs }}>
        {touched && missing.length ? <T v="small" color={colors.danger} center>Please answer the {missing.length} required question{missing.length === 1 ? '' : 's'}.</T> : null}
        <Button title="Submit" icon="send" size="lg" full loading={submit.isPending} onPress={send} />
      </View>
    ) : undefined}>
      {q.isLoading ? <LoadingCards count={2} /> : q.isError ? <ErrorView error={q.error} /> : !s ? null : (
        <View style={{ width: '100%', maxWidth: 680, alignSelf: 'center', gap: spacing.md }}>
          <View>
            <T v="title">{s.title}</T>
            {s.description ? <T muted style={{ marginTop: spacing.xs }}>{s.description}</T> : null}
            {s.isAnonymous ? <View style={{ marginTop: spacing.sm, alignSelf: 'flex-start' }}><Pill label="Anonymous — your name isn’t stored with your answers" tone="success" icon="eye-off-outline" /></View> : null}
          </View>
          {s.questions.map((x, n) => (
            <Card key={x.id} accent={touched && x.required && !answers[x.id]?.trim() ? colors.danger : undefined}>
              <T v="bodyStrong" style={{ marginBottom: spacing.md }}>{n + 1}. {x.text}{x.required ? '' : ' (optional)'}</T>
              {x.type === 'Rating' || x.type === 'Enps' ? <Scale q={x} value={answers[x.id]} onChange={(v) => setAnswers((a) => ({ ...a, [x.id]: v }))} />
                : x.type === 'Choice' ? <Chips options={x.options.map((o) => ({ value: o, label: o }))} value={answers[x.id] ?? null} onChange={(v) => setAnswers((a) => ({ ...a, [x.id]: v }))} />
                : <Field label="Your answer" value={answers[x.id] ?? ''} onChangeText={(t) => setAnswers((a) => ({ ...a, [x.id]: t }))} multiline numberOfLines={3}
                    maxLength={2000} style={{ minHeight: 80, textAlignVertical: 'top' }} />}
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}
