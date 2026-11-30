import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Avatar, Button, Card, ErrorView, Field, Grid, LoadingCards, Pill, Row, Screen, SectionTitle, Stat, T } from '@/components/ui';
import { parseAmount, useRun } from '@/components/useRun';
import { formatDate, money } from '@/lib/format';
import type { CompensationCycle, CompensationLine } from '@/lib/managerTypes';
import { useCompensationCycle, useSetCompensationLine } from '@/lib/managerQueries';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

function LineCard({ line, cycle }: { line: CompensationLine; cycle: CompensationCycle }) {
  const { colors } = useTheme();
  const set = useSetCompensationLine();
  const run = useRun();
  const [percent, setPercent] = useState(line.percent != null ? String(line.percent) : '');
  const [note, setNote] = useState(line.note ?? '');
  const guide = cycle.guidelines.find((g) => g.rating === (line.rating ?? 0));
  const p = parseAmount(percent);
  const preview = p != null ? Math.round(line.currentGross * (1 + p / 100)) : null;
  const dirty = (p ?? null) !== line.percent || note !== (line.note ?? '');

  return (
    <Card accent={line.outsideGuideline ? colors.warning : undefined}>
      <Row gap={spacing.md} align="flex-start">
        <Avatar name={line.employeeName} size={38} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T v="bodyStrong">{line.employeeName}</T>
          <T v="caption" muted>{[line.department, line.rating ? `Rating ${line.rating}` : 'No rating', `now ${money(line.currentGross)}/yr`].filter(Boolean).join(' · ')}</T>
          {guide ? <T v="caption" color={colors.accent}>Guideline {guide.minPercent}–{guide.maxPercent}%</T> : null}
        </View>
        {line.applied ? <Pill label="Applied" tone="success" /> : line.outsideGuideline ? <Pill label="Outside guideline" tone="warning" /> : null}
      </Row>
      {cycle.canEdit ? (
        <View style={{ marginTop: spacing.md }}>
          <Row gap={spacing.md} align="flex-start">
            <View style={{ width: 110 }}><Field label="Raise %" value={percent} onChangeText={setPercent} keyboardType="decimal-pad" placeholder="0" /></View>
            <View style={{ flex: 1 }}><Field label="Note (optional)" value={note} onChangeText={setNote} maxLength={500} /></View>
          </Row>
          <Row style={{ justifyContent: 'space-between' }}>
            <T v="small" muted>{preview != null ? `New: ${money(preview)}/yr (+${money(preview - line.currentGross)})` : 'Not planned yet'}</T>
            <Button title="Save" size="sm" disabled={!dirty} loading={set.isPending} onPress={() => run(() => set.mutateAsync({ lineId: line.id, percent: p, note: note.trim() || null }), 'Saved.')} />
          </Row>
        </View>
      ) : (
        <T v="small" style={{ marginTop: spacing.sm }}>{line.percent != null ? `${line.percent}% → ${money(line.newGross ?? 0)}/yr` : 'No raise planned'}{line.note ? ` · ${line.note}` : ''}</T>
      )}
    </Card>
  );
}

/** One salary-revision cycle: my people, the budget I have, the guideline per rating, and the raise for each. */
export default function CompensationCycleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useCompensationCycle(Number(id));
  const c = q.data;
  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}>
      {q.isLoading ? <LoadingCards count={2} /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !c ? null : (
        <View style={{ width: '100%', maxWidth: 760, alignSelf: 'center' }}>
          <T v="title">{c.name}</T>
          <T v="small" muted>Effective {formatDate(c.effectiveOn)}{c.planningDueOn ? ` · finish by ${formatDate(c.planningDueOn)}` : ''}{c.reviewCycleName ? ` · ratings from ${c.reviewCycleName}` : ''}</T>
          <View style={{ marginTop: spacing.md }}>
            <Grid columns={3} min={3}>
              <Stat label="Budget" value={money(c.budget)} icon="wallet-outline" tone="accent" />
              <Stat label="Planned" value={money(c.planned)} icon="calculator-outline" tone="info" />
              <Stat label="Left" value={money(c.remaining)} icon={c.remaining < 0 ? 'alert-circle-outline' : 'checkmark-circle-outline'} tone={c.remaining < 0 ? 'danger' : 'success'} />
            </Grid>
          </View>
          {!c.canEdit ? <T v="small" muted style={{ marginTop: spacing.sm }}>Planning is closed — HR is reviewing the raises.</T> : null}
          <SectionTitle>{c.pending ? `${c.pending} still to plan` : 'Your team'}</SectionTitle>
          <View style={{ gap: spacing.sm }}>{c.lines.map((l) => <LineCard key={l.id} line={l} cycle={c} />)}</View>
        </View>
      )}
    </Screen>
  );
}
