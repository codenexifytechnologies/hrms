import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { PageHeader } from '@/components/PageHeader';
import { Avatar, Card, Empty, ErrorView, Grid, IconBadge, LoadingCards, Pill, Row, Screen, Segmented, SectionTitle, T, type IconName } from '@/components/ui';
import { LeaveDecisionCard, OvertimeCard, RegularizationCard, useDecision } from '@/features/approvals/Decision';
import { capabilities } from '@/lib/access';
import { formatDate, humanize, money, toIsoDate } from '@/lib/format';
import { useProfileRequests, usePromotions } from '@/lib/managerQueries';
import { useApprovals, useMe } from '@/lib/queries';
import { useExpenses, useTravel } from '@/lib/selfServiceQueries';
import { spacing } from '@/theme/theme';

type Request = { key: string; icon: IconName; who: string; title: string; detail: string; amount?: string; href: Href };

function RequestCard({ r }: { r: Request }) {
  return (
    <Card onPress={() => router.push(r.href)}>
      <Row gap={spacing.md} align="flex-start">
        <Avatar name={r.who} size={40} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <T v="bodyStrong" numberOfLines={1}>{r.who}</T>
          <T v="small" numberOfLines={2}>{r.title}</T>
          <T v="caption" muted numberOfLines={1}>{r.detail}</T>
        </View>
        {r.amount ? <T v="bodyStrong">{r.amount}</T> : <IconBadge icon={r.icon} tone="warning" size={32} />}
      </Row>
    </Card>
  );
}

/** Everything waiting for my decision: leave, overtime, attendance corrections, expense claims and trips from my team; for HR also promotions and profile corrections. */
export default function Approvals() {
  const [scope, setScope] = useState<'mine' | 'all'>('mine');
  const me = useMe();
  const can = capabilities(me.data);
  const q = useApprovals(scope);
  const expenses = useExpenses(can.expenses);
  const travel = useTravel(can.travel);
  const promos = usePromotions(can.promotions);
  const profile = useProfileRequests('Pending', can.hrProfileRequests);
  const decision = useDecision();
  const leave = q.data?.leave ?? [];
  const overtime = q.data?.overtime ?? [];
  const corrections = q.data?.regularizations ?? [];

  const claims: Request[] = (expenses.data?.toReview ?? []).map((c) => ({
    key: `e${c.id}`, icon: 'receipt-outline', who: c.employeeName, title: c.title, amount: money(c.total),
    detail: `${c.itemCount} item${c.itemCount === 1 ? '' : 's'} · ${formatDate(toIsoDate(new Date(c.submittedAtUtc)), { year: false })}`,
    href: { pathname: '/expenses/[id]', params: { id: String(c.id), mode: 'review' } },
  }));
  const trips: Request[] = (travel.data?.toApprove ?? []).map((t) => ({
    key: `t${t.id}`, icon: 'airplane-outline', who: t.employeeName, title: `${t.fromCity} → ${t.toCity} · ${t.purpose}`,
    detail: `${formatDate(t.departOn, { weekday: true, year: false })}${t.returnOn ? ` – ${formatDate(t.returnOn, { year: false })}` : ''} · ${humanize(t.mode)}`,
    href: { pathname: '/travel/[id]', params: { id: String(t.id) } },
  }));
  const promotions: Request[] = promos.data?.isHr ? promos.data.promotions.filter((p) => p.status === 'Proposed').map((p) => ({
    key: `p${p.id}`, icon: 'trending-up-outline', who: p.employeeName, title: p.toTitle ? `${p.fromTitle ?? '—'} → ${p.toTitle}` : 'Salary change',
    detail: `Proposed by ${p.proposedBy} · from ${formatDate(p.effectiveOn, { year: false })}`, href: { pathname: '/promotions/[id]', params: { id: String(p.id) } },
  })) : [];
  const profiles = profile.data?.pages[0]?.items ?? [];
  const profileCount = profile.data?.pages[0]?.totalCount ?? 0;

  const total = leave.length + overtime.length + corrections.length + claims.length + trips.length + promotions.length + profileCount;
  const loading = q.isLoading || (can.expenses && expenses.isLoading) || (can.travel && travel.isLoading);
  const refresh = () => { void q.refetch(); if (can.expenses) void expenses.refetch(); if (can.travel) void travel.refetch(); if (can.promotions) void promos.refetch(); if (can.hrProfileRequests) void profile.refetch(); };

  const section = (title: string, rows: Request[]) => rows.length ? (
    <>
      <SectionTitle>{title} · {rows.length}</SectionTitle>
      <Grid>{rows.map((r) => <RequestCard key={r.key} r={r} />)}</Grid>
    </>
  ) : null;

  return (
    <View style={{ flex: 1 }}>
      <PageHeader title="Approvals" subtitle={loading ? undefined : `${total} waiting`} />
      <Screen onRefresh={refresh} refreshing={q.isRefetching || expenses.isRefetching || travel.isRefetching}>
        {q.data?.canSeeAll ? (
          <View style={{ maxWidth: 360, marginBottom: spacing.sm }}>
            <Segmented value={scope} onChange={setScope} options={[{ value: 'mine', label: 'Routed to me' }, { value: 'all', label: 'Everyone' }]} />
          </View>
        ) : null}
        {loading ? <LoadingCards /> : q.isError ? <ErrorView error={q.error} onRetry={refresh} /> : total === 0 ? (
          <Empty icon="checkmark-done-circle-outline" title="All caught up" message="Nothing is waiting for your decision." />
        ) : (
          <>
            {leave.length > 0 ? <><SectionTitle>Leave · {leave.length}</SectionTitle><Grid>{leave.map((l) => <LeaveDecisionCard key={l.id} l={l} decision={decision} />)}</Grid></> : null}
            {overtime.length > 0 ? <><SectionTitle>Overtime · {overtime.length}</SectionTitle><Grid>{overtime.map((o) => <OvertimeCard key={o.id} o={o} decision={decision} />)}</Grid></> : null}
            {corrections.length > 0 ? <><SectionTitle>Attendance corrections · {corrections.length}</SectionTitle><Grid>{corrections.map((r) => <RegularizationCard key={r.id} r={r} decision={decision} />)}</Grid></> : null}
            {section('Expense claims', claims)}
            {section('Travel', trips)}
            {section('Promotions', promotions)}
            {profileCount > 0 ? (
              <>
                <SectionTitle action={<T v="small" onPress={() => router.push('/hr/profile-requests')} accessibilityRole="link">Open all</T>}>Profile corrections · {profileCount}</SectionTitle>
                <Grid>{profiles.slice(0, 4).map((r) => (
                  <Card key={r.id} onPress={() => router.push('/hr/profile-requests')}>
                    <Row gap={spacing.md}>
                      <Avatar name={r.employeeName} size={40} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <T v="bodyStrong">{r.employeeName}</T>
                        <T v="small" muted numberOfLines={1}>{r.changes.map((c) => c.label).join(', ')}</T>
                      </View>
                      <Pill label="Review" tone="warning" />
                    </Row>
                  </Card>
                ))}</Grid>
              </>
            ) : null}
          </>
        )}
      </Screen>
    </View>
  );
}
