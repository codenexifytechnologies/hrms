import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { View } from 'react-native';
import { Chips } from '@/components/Choice';
import { useFeedback } from '@/components/Feedback';
import { Sheet } from '@/components/Sheet';
import { TimeField } from '@/components/TimeField';
import { Button, Field, Row, T } from '@/components/ui';
import { ApiError } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { useRequestRegularization, type AttendanceMonthDay } from '@/lib/queries';
import { radius, spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

/** "2026-11-28T09:41:07" → "09:41" (org-local times from the API). */
const hhmm = (iso: string | null) => (iso && iso.length >= 16 ? iso.slice(11, 16) : '');

/**
 * Ask to correct a day (forgot to clock in or out, wrong time). Goes to the reporting manager, or HR when there is none;
 * approval regularizes the day. Problems are shown inside the sheet (a toast would be hidden behind it).
 */
export function RegularizeSheet({ day, onClose }: { day: AttendanceMonthDay; onClose: () => void }) {
  const { colors } = useTheme();
  const { toast } = useFeedback();
  const request = useRequestRegularization();
  const [status, setStatus] = useState<'Present' | 'HalfDay'>(day.status === 'HalfDay' ? 'HalfDay' : 'Present');
  const [inTime, setIn] = useState(hhmm(day.firstIn));
  const [outTime, setOut] = useState(hhmm(day.lastOut));
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Why "Send" can't be pressed yet, in words (instead of a silently disabled button).
  const missing = !inTime && !outTime ? 'Pick the correct in time, out time, or both.'
    : inTime && outTime && outTime <= inTime ? 'The out time must be after the in time.'
    : reason.trim().length < 5 ? 'Tell your manager what happened (a few words).'
    : null;

  const send = async () => {
    setError(null);
    try {
      await request.mutateAsync({ date: day.date.slice(0, 10), status, inTime: inTime || null, outTime: outTime || null, reason: reason.trim() });
      toast('Sent for approval. You’ll be notified when it’s decided.');
      onClose();
    } catch (e) {
      setError(e instanceof ApiError && e.status === 404
        ? 'Attendance corrections aren’t available on the server yet. Please ask your administrator to update HRMS.'
        : e instanceof Error ? e.message : 'Couldn’t send the request. Check your connection and try again.');
    }
  };

  return (
    <Sheet title={`Correct ${formatDate(day.date.slice(0, 10), { weekday: true })}`} onClose={onClose}>
      <T v="small" muted style={{ marginBottom: spacing.md }}>Forgot to clock in or out, or the time is wrong? Your manager (or HR) reviews this; once approved the day is updated.</T>
      <Chips label="Mark the day as" options={[{ value: 'Present', label: 'Present' }, { value: 'HalfDay', label: 'Half day' }]} value={status} onChange={setStatus} />
      <Row gap={spacing.sm} align="flex-start">
        <TimeField label="In time" value={inTime} onChange={setIn} placeholder="--:--" />
        <TimeField label="Out time" value={outTime} onChange={setOut} placeholder="--:--" />
      </Row>
      <Field required label="What happened?" value={reason} onChangeText={setReason} multiline numberOfLines={3} maxLength={500}
        placeholder="e.g. Forgot to clock out, phone battery died" style={{ minHeight: 84, textAlignVertical: 'top' }} />
      {error ? (
        <View style={{ flexDirection: 'row', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.dangerSoft, marginBottom: spacing.md }} accessibilityLiveRegion="assertive">
          <Ionicons name="alert-circle" size={18} color={colors.danger} />
          <T v="small" color={colors.danger} style={{ flex: 1 }}>{error}</T>
        </View>
      ) : missing ? <T v="caption" muted style={{ marginBottom: spacing.sm }}>{missing}</T> : null}
      <Button title="Send for approval" icon="send" full size="lg" disabled={!!missing} loading={request.isPending} onPress={send} />
      <Button title="Cancel" kind="ghost" full onPress={onClose} />
    </Sheet>
  );
}
