import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Chips } from '@/components/Choice';
import { useFeedback } from '@/components/Feedback';
import { Button, Card, Empty, ErrorView, Field, IconBadge, LoadingCards, Pill, Row, Screen, T, type IconName } from '@/components/ui';
import { useRun } from '@/components/useRun';
import { openFile } from '@/lib/files';
import { formatDate, humanize, money } from '@/lib/format';
import { useBenefits, useJoinBenefit, useLeaveBenefit, useSaveDependents } from '@/lib/selfServiceQueries';
import type { Dependent, MyBenefit } from '@/lib/selfServiceTypes';
import { radius, spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

const icons: Record<string, IconName> = {
  HealthInsurance: 'medkit-outline', LifeInsurance: 'heart-outline', AccidentInsurance: 'shield-checkmark-outline', Allowance: 'cash-outline',
  Meal: 'restaurant-outline', Transport: 'bus-outline', Wellness: 'fitness-outline', Education: 'school-outline', Other: 'gift-outline',
};
const relations = ['Spouse', 'Child', 'Father', 'Mother', 'FatherInLaw', 'MotherInLaw', 'Other'].map((r) => ({ value: r, label: humanize(r).replace('In Law', 'in-law') }));

/** Family members covered by a plan (name and relation). */
function DependentsSheet({ plan, onClose }: { plan: MyBenefit; onClose: () => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const join = useJoinBenefit();
  const save = useSaveDependents();
  const run = useRun();
  const [list, setList] = useState<Dependent[]>(() => plan.enrollment?.dependents.length ? plan.enrollment.dependents : []);
  const joining = !plan.enrollment || plan.enrollment.status !== 'Active';
  const valid = list.filter((d) => d.name.trim());

  const submit = async () => {
    const ok = joining
      ? await run(() => join.mutateAsync({ planId: plan.planId, dependents: valid }), 'You’ve joined the plan. Your share is deducted from your salary from this month.')
      : await run(() => save.mutateAsync({ enrollmentId: plan.enrollment!.id, dependents: valid }), 'Family members saved.');
    if (ok !== undefined) onClose();
  };

  return (
    <Modal visible animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} onPress={onClose} accessibilityLabel="Close" />
      <View style={{ maxHeight: '85%', backgroundColor: colors.background, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: spacing.lg, paddingBottom: insets.bottom + spacing.lg, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
        <T v="heading">{joining ? `Join ${plan.name}` : 'Family members covered'}</T>
        <T v="small" muted style={{ marginBottom: spacing.md }}>
          {plan.coversDependents ? `Up to ${plan.maxDependents} family member${plan.maxDependents === 1 ? '' : 's'}${plan.dependentContributionPerMonth ? `, ${money(plan.dependentContributionPerMonth)} a month each` : ''}.` : 'This plan covers only you.'}
        </T>
        <ScrollView keyboardShouldPersistTaps="handled">
          {plan.coversDependents ? list.map((d, i) => (
            <Card key={i} style={{ marginBottom: spacing.sm }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <T v="bodyStrong">Person {i + 1}</T>
                <Pressable onPress={() => setList((l) => l.filter((_, n) => n !== i))} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Remove person ${i + 1}`}>
                  <Ionicons name="trash-outline" size={20} color={colors.danger} />
                </Pressable>
              </Row>
              <Field label="Name" value={d.name} onChangeText={(t) => setList((l) => l.map((x, n) => (n === i ? { ...x, name: t } : x)))} maxLength={150} />
              <Chips label="Relation" options={relations} value={d.relation} onChange={(r) => setList((l) => l.map((x, n) => (n === i ? { ...x, relation: r } : x)))} />
            </Card>
          )) : null}
          {plan.coversDependents && list.length < plan.maxDependents ? (
            <Button title="Add family member" kind="ghost" icon="person-add-outline" full onPress={() => setList((l) => [...l, { name: '', relation: 'Spouse', dateOfBirth: null }])} />
          ) : null}
        </ScrollView>
        <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
          <Button title={joining ? 'Join plan' : 'Save'} full size="lg" loading={join.isPending || save.isPending} onPress={submit} />
          <Button title="Cancel" kind="ghost" full onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

/** My perks & benefits: what I'm covered by, what I can join, and the family members covered. */
export default function Benefits() {
  const { colors } = useTheme();
  const q = useBenefits();
  const leave = useLeaveBenefit();
  const run = useRun();
  const { confirm } = useFeedback();
  const [sheet, setSheet] = useState<MyBenefit | null>(null);
  const plans = q.data ?? [];
  const mine = plans.filter((p) => p.enrollment?.status === 'Active');
  const others = plans.filter((p) => p.enrollment?.status !== 'Active');

  const card = (p: MyBenefit) => {
    const enrolled = p.enrollment?.status === 'Active';
    return (
      <Card key={p.planId}>
        <Row gap={spacing.md} align="flex-start">
          <IconBadge icon={icons[p.category] ?? 'gift-outline'} tone={enrolled ? 'success' : 'accent'} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <T v="bodyStrong">{p.name}</T>
            <T v="small" muted>{[humanize(p.category), p.provider].filter(Boolean).join(' · ')}</T>
          </View>
          <Pill label={enrolled ? 'Covered' : p.canJoin ? 'Can join' : 'Not eligible'} tone={enrolled ? 'success' : p.canJoin ? 'accent' : 'neutral'} />
        </Row>
        {p.description ? <T v="small" style={{ marginTop: spacing.sm }}>{p.description}</T> : null}
        <Row gap={spacing.lg} wrap style={{ marginTop: spacing.sm }}>
          {p.coverageAmount ? <View><T v="caption" muted>COVER</T><T v="bodyStrong">{money(p.coverageAmount)}</T></View> : null}
          {p.allowancePerMonth ? <View><T v="caption" muted>YOU GET</T><T v="bodyStrong">{money(p.allowancePerMonth)}/mo</T></View> : null}
          {enrolled && p.monthlyDeduction ? <View><T v="caption" muted>YOUR SHARE</T><T v="bodyStrong">{money(p.monthlyDeduction)}/mo</T></View> : null}
          {!enrolled && p.employeeContributionPerMonth ? <View><T v="caption" muted>COSTS YOU</T><T v="bodyStrong">{money(p.employeeContributionPerMonth)}/mo</T></View> : null}
          {p.policyNumber ? <View><T v="caption" muted>POLICY</T><T v="bodyStrong">{p.policyNumber}</T></View> : null}
        </Row>
        {enrolled && p.enrollment ? (
          <T v="caption" muted style={{ marginTop: spacing.sm }}>
            Since {formatDate(p.enrollment.startsOn)}{p.enrollment.endsOn ? ` · ends ${formatDate(p.enrollment.endsOn)}` : ''}
            {p.enrollment.dependents.length ? ` · covers ${p.enrollment.dependents.map((d) => d.name).join(', ')}` : ''}
          </T>
        ) : null}
        {p.note ? <T v="caption" color={colors.textMuted} style={{ marginTop: spacing.xs }}>{p.note}</T> : null}
        <Row gap={spacing.sm} wrap style={{ marginTop: spacing.md }}>
          {p.canJoin ? <Button title="Join" size="sm" icon="add-circle-outline" onPress={() => setSheet(p)} /> : null}
          {p.canEditDependents ? <Button title="Family members" size="sm" kind="secondary" icon="people-outline" onPress={() => setSheet(p)} /> : null}
          {p.hasDocument ? <Button title="Policy document" size="sm" kind="secondary" icon="document-outline" onPress={() => run(() => openFile(`/api/v1/me/benefits/${p.planId}/document`))} /> : null}
          {p.canLeave ? <Button title="Leave plan" size="sm" kind="ghost" onPress={async () => {
            if (await confirm({ title: `Leave ${p.name}?`, message: 'Cover continues to the end of this month.', confirm: 'Leave plan', danger: true }))
              await run(() => leave.mutateAsync(p.planId), 'You’ve left the plan.');
          }} /> : null}
        </Row>
      </Card>
    );
  };

  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      {q.isLoading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : plans.length === 0 ? (
        <Empty icon="gift-outline" title="No benefits yet" message="Insurance, allowances and perks your company offers appear here." />
      ) : (
        <View style={{ gap: spacing.md }}>
          {mine.length ? <T v="heading">You’re covered by</T> : null}
          {mine.map(card)}
          {others.length ? <T v="heading" style={{ marginTop: mine.length ? spacing.lg : 0 }}>Other plans</T> : null}
          {others.map(card)}
        </View>
      )}
      {sheet ? <DependentsSheet plan={sheet} onClose={() => setSheet(null)} /> : null}
    </Screen>
  );
}
