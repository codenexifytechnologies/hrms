import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Chips, SelectField } from '@/components/Choice';
import { Sheet } from '@/components/Sheet';
import { Button, Card, ErrorView, Field, LoadingCards, Pill, Row, Screen, SectionTitle, T } from '@/components/ui';
import { useRun } from '@/components/useRun';
import { formatDate, humanize, money } from '@/lib/format';
import type { AssetCondition, AssetStatus } from '@/lib/hrTypes';
import { useAssetStatus, useAssignAsset, useHrAsset, useReturnAsset } from '@/lib/hrQueries';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

const conditions: { value: AssetCondition; label: string }[] = [{ value: 'New', label: 'New' }, { value: 'Good', label: 'Good' }, { value: 'Fair', label: 'Fair' }, { value: 'Damaged', label: 'Damaged' }];

/** One asset: details and who had it; assign it, take it back, or send it for repair. */
export default function HrAsset() {
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useHrAsset(Number(id));
  const assign = useAssignAsset();
  const take = useReturnAsset();
  const setStatus = useAssetStatus();
  const run = useRun();
  const [sheet, setSheet] = useState<'assign' | 'return' | null>(null);
  const [who, setWho] = useState<number | null>(null);
  const [condition, setCondition] = useState<AssetCondition>('Good');
  const [notes, setNotes] = useState('');
  const d = q.data;
  const status: AssetStatus | undefined = d?.row?.status;

  return (
    <Screen onRefresh={() => q.refetch()} refreshing={q.isRefetching}
      footer={status === 'Available' ? <Button title="Assign to someone" icon="person-add-outline" full onPress={() => setSheet('assign')} />
        : status === 'Assigned' ? <Button title="Take back" icon="return-down-back-outline" full onPress={() => setSheet('return')} /> : undefined}>
      {q.isLoading ? <LoadingCards count={2} /> : q.isError ? <ErrorView error={q.error} onRetry={() => q.refetch()} /> : !d ? null : (
        <View style={{ width: '100%', maxWidth: 680, alignSelf: 'center' }}>
          <Row style={{ justifyContent: 'space-between' }} align="flex-start">
            <View style={{ flex: 1 }}><T v="title">{d.asset.name}</T><T v="small" muted>{[d.asset.assetTag, d.asset.category, d.asset.serialNumber ? `S/N ${d.asset.serialNumber}` : null].filter(Boolean).join(' · ')}</T></View>
            {status ? <Pill label={humanize(status)} tone={status === 'Available' ? 'success' : status === 'Assigned' ? 'accent' : 'warning'} /> : null}
          </Row>
          <Card style={{ marginTop: spacing.md }}>
            {d.row?.employeeName ? <T><T v="bodyStrong">With {d.row.employeeName}</T> since {formatDate(d.row.assignedOn)}{d.row.acknowledged ? '' : ' (receipt not confirmed yet)'}</T> : null}
            <T v="small" muted style={{ marginTop: 4 }}>
              {[`Condition: ${humanize(d.asset.condition)}`, d.asset.purchaseDate ? `bought ${formatDate(d.asset.purchaseDate)}` : null, d.asset.purchaseCost ? money(d.asset.purchaseCost) : null,
                d.asset.warrantyUntil ? `warranty till ${formatDate(d.asset.warrantyUntil)}` : null].filter(Boolean).join(' · ')}
            </T>
            {d.asset.description ? <T v="small" style={{ marginTop: 4 }}>{d.asset.description}</T> : null}
          </Card>
          {status === 'Available' || status === 'UnderRepair' ? (
            <Row gap={spacing.sm} style={{ marginTop: spacing.md }}>
              {status === 'Available' ? <Button title="Send for repair" size="sm" kind="secondary" onPress={() => run(() => setStatus.mutateAsync({ id: d.id, status: 'UnderRepair' }), 'Status updated.')} />
                : <Button title="Back from repair" size="sm" kind="secondary" onPress={() => run(() => setStatus.mutateAsync({ id: d.id, status: 'Available' }), 'Status updated.')} />}
            </Row>
          ) : null}
          <SectionTitle>History</SectionTitle>
          {d.history.length === 0 ? <T muted>Never assigned.</T> : (
            <Card padded={false}>
              {d.history.map((h, i) => (
                <View key={h.assignmentId} style={{ padding: spacing.md, borderBottomWidth: i === d.history.length - 1 ? 0 : 1, borderColor: colors.border }}>
                  <T v="bodyStrong">{h.employeeName}</T>
                  <T v="caption" muted>{formatDate(h.assignedOn)} – {h.returnedOn ? formatDate(h.returnedOn) : 'now'} · out {humanize(h.conditionOut)}{h.conditionIn ? `, back ${humanize(h.conditionIn)}` : ''} · by {h.assignedBy}</T>
                  {h.notes ? <T v="small">{h.notes}</T> : null}
                </View>
              ))}
            </Card>
          )}
        </View>
      )}
      {sheet === 'assign' && d ? (
        <Sheet title="Assign asset" onClose={() => setSheet(null)}>
          <SelectField required label="To" value={who} onChange={setWho} options={d.people.map((p) => ({ value: p.id, label: p.name }))} />
          <Field label="Notes (optional)" value={notes} onChangeText={setNotes} maxLength={500} />
          <Button title="Assign" full loading={assign.isPending} disabled={!who} onPress={async () => {
            if (who && await run(() => assign.mutateAsync({ id: d.id, employeeId: who, expectedReturn: null, notes: notes.trim() || null }), 'Assigned. They’ll be asked to confirm receipt.') !== undefined) { setSheet(null); setNotes(''); }
          }} />
          <Button title="Cancel" kind="ghost" full onPress={() => setSheet(null)} />
        </Sheet>
      ) : sheet === 'return' && d ? (
        <Sheet title="Take back" onClose={() => setSheet(null)}>
          <Chips label="Condition" options={conditions} value={condition} onChange={setCondition} />
          <Field label="Notes (optional)" value={notes} onChangeText={setNotes} maxLength={500} />
          <Button title="Take back" full loading={take.isPending} onPress={async () => {
            if (await run(() => take.mutateAsync({ id: d.id, condition, notes: notes.trim() || null }), 'Asset taken back.') !== undefined) { setSheet(null); setNotes(''); }
          }} />
          <Button title="Cancel" kind="ghost" full onPress={() => setSheet(null)} />
        </Sheet>
      ) : null}
    </Screen>
  );
}
