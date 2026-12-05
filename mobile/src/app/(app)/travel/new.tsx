import { router } from 'expo-router';
import { useState } from 'react';
import { Switch, View } from 'react-native';
import { Chips } from '@/components/Choice';
import { DateField } from '@/components/DateField';
import { Button, Card, Field, Row, Screen, T } from '@/components/ui';
import { parseAmount, useRun } from '@/components/useRun';
import { addDays, todayIso } from '@/lib/format';
import { useSubmitTravel } from '@/lib/selfServiceQueries';
import type { TravelMode } from '@/lib/selfServiceTypes';
import { spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

const modes: { value: TravelMode; label: string }[] = [
  { value: 'Flight', label: 'Flight' }, { value: 'Train', label: 'Train' }, { value: 'Bus', label: 'Bus' },
  { value: 'Cab', label: 'Cab' }, { value: 'OwnVehicle', label: 'Own vehicle' }, { value: 'Other', label: 'Other' },
];

/** A travel request for my manager to approve. */
export default function NewTrip() {
  const { colors } = useTheme();
  const submit = useSubmitTravel();
  const run = useRun();
  const [purpose, setPurpose] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [depart, setDepart] = useState(addDays(todayIso(), 1));
  const [roundTrip, setRoundTrip] = useState(true);
  const [ret, setRet] = useState(addDays(todayIso(), 2));
  const [mode, setMode] = useState<TravelMode>('Train');
  const [hotel, setHotel] = useState(false);
  const [cost, setCost] = useState('');
  const [advance, setAdvance] = useState('');
  const [notes, setNotes] = useState('');
  const [touched, setTouched] = useState(false);

  const returnOn = roundTrip ? (ret < depart ? depart : ret) : null;
  const problem = !purpose.trim() ? 'Say what the trip is for.' : !from.trim() || !to.trim() ? 'Enter where you’re travelling from and to.' : null;

  const send = async () => {
    setTouched(true);
    if (problem) return;
    const r = await run(() => submit.mutateAsync({
      purpose: purpose.trim(), fromCity: from.trim(), toCity: to.trim(), departOn: depart, returnOn, mode, needsAccommodation: hotel,
      estimatedCost: parseAmount(cost), advanceRequested: parseAmount(advance), notes: notes.trim() || null,
    }), 'Travel request sent for approval.');
    if (r) router.replace({ pathname: '/travel/[id]', params: { id: String(r.id) } });
  };

  return (
    <Screen footer={
      <View style={{ gap: spacing.xs }}>
        {touched && problem ? <T v="small" color={colors.danger} center>{problem}</T> : null}
        <Button title="Send for approval" icon="send" size="lg" full loading={submit.isPending} onPress={send} />
      </View>
    }>
      <View style={{ width: '100%', maxWidth: 680, alignSelf: 'center' }}>
        <Field required label="Purpose" value={purpose} onChangeText={setPurpose} placeholder="e.g. Customer workshop" maxLength={300} />
        <Row gap={spacing.md} align="flex-start">
          <View style={{ flex: 1 }}><Field required label="From" value={from} onChangeText={setFrom} placeholder="City" maxLength={100} /></View>
          <View style={{ flex: 1 }}><Field required label="To" value={to} onChangeText={setTo} placeholder="City" maxLength={100} /></View>
        </Row>
        <Card style={{ marginBottom: spacing.md }}>
          <DateField required label="Departure" value={depart} onChange={setDepart} min={todayIso()} />
          <Row style={{ justifyContent: 'space-between', marginBottom: spacing.md }}>
            <T v="bodyStrong">Return trip</T>
            <Switch value={roundTrip} onValueChange={setRoundTrip} trackColor={{ true: colors.accent }} accessibilityLabel="Return trip" />
          </Row>
          {roundTrip ? <DateField required label="Return" value={returnOn ?? depart} onChange={setRet} min={depart} /> : null}
        </Card>
        <Chips label="Travel by" options={modes} value={mode} onChange={setMode} />
        <Row style={{ justifyContent: 'space-between', marginBottom: spacing.md }}>
          <T v="bodyStrong">Needs a hotel</T>
          <Switch value={hotel} onValueChange={setHotel} trackColor={{ true: colors.accent }} accessibilityLabel="Needs a hotel" />
        </Row>
        <Row gap={spacing.md} align="flex-start">
          <View style={{ flex: 1 }}><Field label="Estimated cost (₹)" value={cost} onChangeText={setCost} keyboardType="numeric" placeholder="Optional" /></View>
          <View style={{ flex: 1 }}><Field label="Advance needed (₹)" value={advance} onChangeText={setAdvance} keyboardType="numeric" placeholder="Optional" /></View>
        </Row>
        <Field label="Notes" value={notes} onChangeText={setNotes} multiline numberOfLines={3} maxLength={1000} placeholder="Preferred timings, seat, hotel area…"
          style={{ minHeight: 80, textAlignVertical: 'top' }} />
      </View>
    </Screen>
  );
}
