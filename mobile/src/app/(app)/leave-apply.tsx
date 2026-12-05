import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { DateField } from '@/components/DateField';
import { useFeedback } from '@/components/Feedback';
import { Button, Card, Field, FieldLabel, LoadingCards, Row, Screen, Segmented, T } from '@/components/ui';
import { api } from '@/lib/api';
import { days as daysText, todayIso } from '@/lib/format';
import { useApplyLeave, useBalances, useLeaveTypes } from '@/lib/queries';
import { radius, spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

export default function ApplyLeave() {
  const { colors, sizeClass } = useTheme();
  const types = useLeaveTypes();
  const balances = useBalances();
  const apply = useApplyLeave();
  const { toast } = useFeedback();
  const [pickedType, setTypeId] = useState<number | null>(null);
  const [from, setFrom] = useState(todayIso());
  const [pickedTo, setTo] = useState(todayIso());
  const [halfDay, setHalfDay] = useState(false);
  const [session, setSession] = useState<'FirstHalf' | 'SecondHalf'>('FirstHalf');
  const [reason, setReason] = useState('');
  const [preview, setPreview] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Derived rather than synced with effects: the first leave type until one is picked; "to" never before "from".
  const typeId = pickedType ?? types.data?.[0]?.id ?? null;
  const to = halfDay || pickedTo < from ? from : pickedTo;

  // Working days the request would take (weekends and holidays don't count), shown before submitting.
  useEffect(() => {
    if (typeId == null) return;
    let alive = true;
    const t = setTimeout(() => {
      api<{ days: number }>('/api/v1/me/leave/preview', {
        method: 'POST', body: { leaveTypeId: typeId, fromDate: from, toDate: halfDay ? from : to, isHalfDay: halfDay, halfDaySession: halfDay ? session : null, reason: reason || '-' },
      }).then((r) => alive && setPreview(r.days)).catch(() => alive && setPreview(null));
    }, 250);
    return () => { alive = false; clearTimeout(t); };
  }, [typeId, from, to, halfDay, session]); // eslint-disable-line react-hooks/exhaustive-deps

  const balance = balances.data?.find((b) => b.leaveTypeId === typeId);
  const valid = typeId != null && reason.trim().length >= 3 && to >= from;

  const submit = async () => {
    if (!valid || typeId == null) return;
    setError(null);
    try {
      await apply.mutateAsync({ leaveTypeId: typeId, fromDate: from, toDate: halfDay ? from : to, isHalfDay: halfDay, halfDaySession: halfDay ? session : null, reason: reason.trim() });
      toast('Leave request sent for approval.');
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t apply.');
    }
  };

  if (types.isLoading) return <Screen><LoadingCards count={2} /></Screen>;

  return (
    <Screen>
      <View style={{ width: '100%', maxWidth: 640, alignSelf: 'center' }}>
        <FieldLabel label="Leave type" required />
        <Row wrap gap={spacing.sm} style={{ marginTop: spacing.xs, marginBottom: spacing.lg }}>
          {(types.data ?? []).map((t) => {
            const on = t.id === typeId;
            const b = balances.data?.find((x) => x.leaveTypeId === t.id);
            return (
              <Pressable key={t.id} onPress={() => setTypeId(t.id)} accessibilityRole="radio" accessibilityState={{ selected: on }}
                style={{ paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.md, borderWidth: 1.5, borderColor: on ? colors.accent : colors.border, backgroundColor: on ? colors.accentSoft : colors.surface }}>
                <T v="bodyStrong" color={on ? colors.accent : colors.text}>{t.name}</T>
                {b ? <T v="caption" muted>{b.available} left</T> : null}
              </Pressable>
            );
          })}
        </Row>

        <Card>
          <Row style={{ justifyContent: 'space-between', marginBottom: spacing.md }}>
            <T v="bodyStrong">Half day</T>
            <Switch value={halfDay} onValueChange={setHalfDay} trackColor={{ true: colors.accent }} accessibilityLabel="Half day" />
          </Row>
          <View style={{ flexDirection: sizeClass === 'compact' ? 'column' : 'row', gap: sizeClass === 'compact' ? 0 : spacing.md }}>
            <DateField required label={halfDay ? 'Date' : 'From'} value={from} onChange={setFrom} />
            {!halfDay ? <DateField required label="To" value={to} onChange={setTo} min={from} /> : null}
          </View>
          {halfDay ? (
            <Segmented value={session} onChange={setSession} options={[{ value: 'FirstHalf', label: 'Morning' }, { value: 'SecondHalf', label: 'Afternoon' }]} />
          ) : null}
          <View style={{ marginTop: spacing.lg, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.accentSoft }}>
            <T v="bodyStrong" color={colors.accent}>{preview == null ? 'Working out the days…' : `${daysText(preview)} of leave`}</T>
            {balance ? <T v="small" muted>{balance.available} {balance.leaveType} days available{preview != null && preview > balance.available ? ' — this is more than your balance' : ''}</T> : null}
          </View>
        </Card>

        <View style={{ marginTop: spacing.lg }}>
          <Field required label="Reason" value={reason} onChangeText={setReason} multiline numberOfLines={3} maxLength={500}
            placeholder="e.g. Family function in Pune" style={{ minHeight: 80, textAlignVertical: 'top' }} hint={`${reason.length}/500`} />
        </View>
        {error ? <T v="small" color={colors.danger} style={{ marginBottom: spacing.md }}>{error}</T> : null}
        <Button title="Send request" size="lg" full icon="paper-plane-outline" loading={apply.isPending} disabled={!valid} onPress={submit} />
      </View>
    </Screen>
  );
}
