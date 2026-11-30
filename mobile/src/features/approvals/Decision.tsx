import { View } from 'react-native';
import { useFeedback } from '@/components/Feedback';
import { Avatar, Button, Card, Pill, Row, T } from '@/components/ui';
import { days, formatDate, formatRange, formatTime, humanize, timeAgo } from '@/lib/format';
import { useDecide } from '@/lib/queries';
import type { LeaveRequest, OvertimeRequest, Regularization } from '@/lib/types';
import { spacing } from '@/theme/theme';

type Kind = 'leave' | 'overtime' | 'regularizations';

/** Approve / reject with the same confirmations everywhere (also used by HR's leave list). */
export function useDecision() {
  const decide = useDecide();
  const { confirm, toast } = useFeedback();
  return {
    busy: decide.isPending,
    approve: async (kind: Kind, id: number, who: string) => {
      try {
        await decide.mutateAsync({ kind, id, approve: true });
        toast(`Approved for ${who}.`);
      } catch (e) {
        toast(e instanceof Error ? e.message : 'Couldn’t approve.', 'error');
      }
    },
    reject: async (kind: Kind, id: number, who: string) => {
      const reason = await confirm({
        title: `Reject ${who}’s request?`, message: 'They will see your reason.', confirm: 'Reject', danger: true,
        input: { placeholder: 'Reason (required)', required: true },
      });
      if (typeof reason !== 'string') return;
      try {
        await decide.mutateAsync({ kind, id, approve: false, notes: reason });
        toast('Request rejected.', 'info');
      } catch (e) {
        toast(e instanceof Error ? e.message : 'Couldn’t reject.', 'error');
      }
    },
  };
}

export function LeaveDecisionCard({ l, decision }: { l: LeaveRequest; decision: ReturnType<typeof useDecision> }) {
  return (
    <Card accent={l.color || undefined}>
      <Row gap={spacing.md} align="flex-start">
        <Avatar name={l.employeeName} size={42} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T v="bodyStrong" numberOfLines={1}>{l.employeeName}</T>
          <T v="small" muted>{l.employeeCode} · applied {timeAgo(l.appliedAtUtc)}</T>
        </View>
        <Pill label={l.isHalfDay ? 'Half day' : days(l.days)} tone="info" />
      </Row>
      <T v="bodyStrong" style={{ marginTop: spacing.md }}>{l.leaveType}</T>
      <T v="small" muted>{formatRange(l.from, l.to)}</T>
      {l.reason ? <T v="small" style={{ marginTop: spacing.xs }}>“{l.reason}”</T> : null}
      {l.status === 'Pending' ? (
        <Row gap={spacing.sm} style={{ marginTop: spacing.md }}>
          <View style={{ flex: 1 }}><Button title="Reject" kind="danger" icon="close" full disabled={decision.busy} onPress={() => decision.reject('leave', l.id, l.employeeName)} /></View>
          <View style={{ flex: 1 }}><Button title="Approve" kind="success" icon="checkmark" full disabled={decision.busy} onPress={() => decision.approve('leave', l.id, l.employeeName)} /></View>
        </Row>
      ) : (
        <Row style={{ marginTop: spacing.sm }} gap={spacing.sm}>
          <Pill label={l.status} tone={l.status === 'Approved' ? 'success' : l.status === 'Rejected' ? 'danger' : 'neutral'} />
          {l.decidedBy ? <T v="small" muted>by {l.decidedBy}</T> : null}
        </Row>
      )}
    </Card>
  );
}

/** An attendance correction: what the day shows now next to what the employee asks for. */
export function RegularizationCard({ r, decision }: { r: Regularization; decision: ReturnType<typeof useDecision> }) {
  return (
    <Card>
      <Row gap={spacing.md} align="flex-start">
        <Avatar name={r.employeeName} size={42} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T v="bodyStrong" numberOfLines={1}>{r.employeeName}</T>
          <T v="small" muted>{r.employeeCode} · {formatDate(r.date, { weekday: true })}</T>
        </View>
        <Pill label={r.requestedStatus === 'HalfDay' ? 'Half day' : 'Present'} tone="info" icon="create-outline" />
      </Row>
      <Row gap={spacing.xl} style={{ marginTop: spacing.md }}>
        <View>
          <T v="caption" muted>NOW</T>
          <T v="small">{r.currentStatus ? humanize(r.currentStatus) : 'Not marked'}</T>
          <T v="small" muted>{formatTime(r.currentFirstIn)} – {formatTime(r.currentLastOut)}</T>
        </View>
        <View>
          <T v="caption" muted>ASKED FOR</T>
          <T v="small" style={{ fontWeight: '700' }}>{r.requestedStatus === 'HalfDay' ? 'Half day' : 'Present'}</T>
          <T v="small" style={{ fontWeight: '700' }}>{r.inTime ?? '—'} – {r.outTime ?? '—'}</T>
        </View>
      </Row>
      <T v="small" style={{ marginTop: spacing.sm }}>“{r.reason}”</T>
      <Row gap={spacing.sm} style={{ marginTop: spacing.md }}>
        <View style={{ flex: 1 }}><Button title="Reject" kind="danger" icon="close" full disabled={decision.busy} onPress={() => decision.reject('regularizations', r.id, r.employeeName)} /></View>
        <View style={{ flex: 1 }}><Button title="Approve" kind="success" icon="checkmark" full disabled={decision.busy} onPress={() => decision.approve('regularizations', r.id, r.employeeName)} /></View>
      </Row>
    </Card>
  );
}

export function OvertimeCard({ o, decision }: { o: OvertimeRequest; decision: ReturnType<typeof useDecision> }) {
  return (
    <Card>
      <Row gap={spacing.md} align="flex-start">
        <Avatar name={o.employeeName} size={42} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T v="bodyStrong" numberOfLines={1}>{o.employeeName}</T>
          <T v="small" muted>{o.employeeCode} · {formatDate(o.date, { weekday: true })}</T>
        </View>
        <Pill label={`${Math.round(o.minutes / 6) / 10} h`} tone="warning" icon="time-outline" />
      </Row>
      <T v="bodyStrong" style={{ marginTop: spacing.md }}>Overtime</T>
      {o.reason ? <T v="small" style={{ marginTop: spacing.xs }}>“{o.reason}”</T> : null}
      <Row gap={spacing.sm} style={{ marginTop: spacing.md }}>
        <View style={{ flex: 1 }}><Button title="Reject" kind="danger" icon="close" full disabled={decision.busy} onPress={() => decision.reject('overtime', o.id, o.employeeName)} /></View>
        <View style={{ flex: 1 }}><Button title="Approve" kind="success" icon="checkmark" full disabled={decision.busy} onPress={() => decision.approve('overtime', o.id, o.employeeName)} /></View>
      </Row>
    </Card>
  );
}
