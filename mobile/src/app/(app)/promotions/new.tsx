import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { SelectField } from '@/components/Choice';
import { DateField } from '@/components/DateField';
import { Button, ErrorView, Field, LoadingCards, Screen, T } from '@/components/ui';
import { parseAmount, useRun } from '@/components/useRun';
import { usePromotionForm, useProposePromotion } from '@/lib/managerQueries';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

/** Propose a promotion (new title and/or salary) for someone in my team; HR decides. */
export default function ProposePromotion() {
  const { colors } = useTheme();
  const [employeeId, setEmployeeId] = useState<number | null>(null);
  const q = usePromotionForm(employeeId);
  const propose = useProposePromotion();
  const run = useRun();
  const [title, setTitle] = useState<number | null>(null);
  const [gross, setGross] = useState('');
  const [effective, setEffective] = useState<string | null>(null);
  const [why, setWhy] = useState('');
  const [review, setReview] = useState<number | null>(null);
  const f = q.data;
  const effectiveOn = effective ?? f?.defaultEffectiveOn ?? '';
  const problem = !employeeId ? 'Choose who.' : !title && !parseAmount(gross) ? 'Choose a new title or enter a new salary (or both).'
    : why.trim().length < 20 ? 'Explain why in at least 20 characters.' : null;

  const send = async () => {
    if (problem || !employeeId) return;
    const r = await run(() => propose.mutateAsync({ employeeId, toDesignationId: title, proposedAnnualGross: parseAmount(gross), effectiveOn, justification: why.trim(), performanceReviewId: review }),
      'Promotion proposed.');
    if (r) router.replace({ pathname: '/promotions/[id]', params: { id: String(r.id) } });
  };

  if (q.isLoading && !f) return <Screen><LoadingCards count={2} /></Screen>;
  if (q.isError) return <Screen><ErrorView error={q.error} onRetry={() => q.refetch()} /></Screen>;
  return (
    <Screen footer={
      <View style={{ gap: spacing.xs }}>
        {problem && why ? <T v="small" color={colors.danger} center>{problem}</T> : null}
        <Button title="Send to HR" icon="send" size="lg" full loading={propose.isPending} disabled={!!problem} onPress={send} />
      </View>
    }>
      <View style={{ width: '100%', maxWidth: 680, alignSelf: 'center' }}>
        <SelectField required label="Who" value={employeeId} onChange={(id) => { setEmployeeId(id); setReview(null); }} options={(f?.people ?? []).map((p) => ({ value: p.id, label: p.name }))} />
        <SelectField label="New job title (optional)" value={title ?? -1} onChange={(id) => setTitle(id === -1 ? null : id)}
          options={[{ value: -1, label: 'Keep current title' }, ...(f?.designations ?? []).map((d) => ({ value: d.id, label: d.name }))]} />
        <Field label="New annual gross (₹, optional)" value={gross} onChangeText={setGross} keyboardType="numeric" placeholder="e.g. 900000" />
        {effectiveOn ? <DateField required label="Effective from" value={effectiveOn} onChange={setEffective} /> : null}
        {f?.reviews.length ? (
          <SelectField label="Based on review (optional)" value={review ?? -1} onChange={(id) => setReview(id === -1 ? null : id)}
            options={[{ value: -1, label: 'None' }, ...f.reviews.map((r) => ({ value: r.id, label: r.name, hint: r.rating ? `Rating ${r.rating}` : undefined }))]} />
        ) : null}
        <Field required label="Why" value={why} onChangeText={setWhy} multiline numberOfLines={5} maxLength={4000} style={{ minHeight: 120, textAlignVertical: 'top' }}
          hint={`${why.length}/4000 · at least 20 characters`} placeholder="Impact, responsibilities already taken on, review results…" />
      </View>
    </Screen>
  );
}
