import { router, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar, Card, CONTENT_MAX, ErrorView, IconBadge, ListRow, Skeleton, T, type IconName, type Tone } from '@/components/ui';
import { HomeHero } from '@/features/home/HomeHero';
import { LeaveRings } from '@/features/home/LeaveRings';
import { Shortcuts } from '@/features/home/Shortcuts';
import { TeamBar } from '@/features/home/TeamBar';
import { capabilities } from '@/lib/access';
import { days, formatDate } from '@/lib/format';
import { useApprovals, useBalances, useCelebrations, useHrDashboard, useMe, useMyLeave, useToday } from '@/lib/queries';
import { day, spacing } from '@/theme/theme';
import { useTheme } from '@/theme/ThemeProvider';

function Section({ title, action, children }: { title: string; action?: { label: string; href: Href }; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ marginTop: spacing.xxl }}>
      <View style={styles.sectionHead}>
        <T v="heading" accessibilityRole="header">{title}</T>
        {action ? <Text onPress={() => router.push(action.href)} style={{ color: colors.accent, fontWeight: '600', fontSize: 14 }} accessibilityRole="link">{action.label}</Text> : null}
      </View>
      {children}
    </View>
  );
}

export default function Home() {
  const { colors, sizeClass } = useTheme();
  const insets = useSafeAreaInsets();
  const me = useMe();
  const can = capabilities(me.data);
  const today = useToday(can.attendance);
  const balances = useBalances(can.leave);
  const myLeave = useMyLeave(can.leave);
  const approvals = useApprovals('mine', can.approvals); // only people who approve anything ask for the queue
  const hr = useHrDashboard(can.hr);
  const celebrations = useCelebrations(can.people);
  const wide = sizeClass !== 'compact';

  const refreshing = me.isRefetching || today.isRefetching || balances.isRefetching || hr.isRefetching;
  const refresh = () => {
    void me.refetch();
    if (can.attendance) void today.refetch();
    if (can.leave) { void balances.refetch(); void myLeave.refetch(); }
    if (can.approvals) void approvals.refetch();
    if (can.hr) void hr.refetch();
    if (can.people) void celebrations.refetch();
  };

  if (me.isError) return <View style={{ flex: 1, paddingTop: insets.top, backgroundColor: colors.background }}><ErrorView error={me.error} onRetry={() => me.refetch()} /></View>;

  const m = me.data;
  const name = m?.employee?.firstName ?? m?.user.fullName.split(' ')[0] ?? '';
  const pendingApprovals = (approvals.data?.leave.length ?? 0) + (approvals.data?.overtime.length ?? 0) + (approvals.data?.regularizations?.length ?? 0);
  const myPending = (myLeave.data ?? []).filter((l) => l.status === 'Pending');
  const todayCelebrations = (celebrations.data ?? []).filter((c) => c.isToday);
  const upcoming = (celebrations.data ?? []).filter((c) => !c.isToday).slice(0, 8);
  const unread = m?.badges.unreadNotifications ?? 0;

  // What needs attention, most actionable first. Only rows that have something to say.
  const needs: { key: string; icon: IconName; tone: Tone; title: string; subtitle: string; href: Href }[] = [];
  if (can.approvals && pendingApprovals > 0) needs.push({ key: 'approvals', icon: 'checkmark-done', tone: 'warning', title: `${pendingApprovals} request${pendingApprovals === 1 ? '' : 's'} waiting for your decision`, subtitle: [...(approvals.data?.leave ?? []).map((l) => l.employeeName), ...(approvals.data?.overtime ?? []).map((o) => o.employeeName)].slice(0, 3).join(', '), href: '/approvals' });
  if (can.hr && (hr.data?.pendingLeave ?? 0) > 0 && !can.approvals) needs.push({ key: 'hrleave', icon: 'calendar', tone: 'warning', title: `${hr.data!.pendingLeave} leave requests pending`, subtitle: 'Across the company', href: '/hr/leave' });
  for (const l of myPending.slice(0, 2)) needs.push({ key: `mine${l.id}`, icon: 'hourglass-outline', tone: 'info', title: `Your ${l.leaveType.toLowerCase()} is awaiting approval`, subtitle: `${days(l.days)}, from ${formatDate(l.from, { weekday: true, year: false })}`, href: '/leave' });
  for (const c of todayCelebrations.slice(0, 3)) needs.push({ key: `c${c.employeeId}${c.kind}`, icon: c.kind === 'Birthday' ? 'gift' : 'ribbon', tone: 'danger', title: c.kind === 'Birthday' ? `It’s ${c.name}’s birthday` : `${c.name} completes ${c.years} year${c.years === 1 ? '' : 's'} today`, subtitle: 'Send your wishes on the social wall', href: '/wall' });
  if (unread > 0) needs.push({ key: 'unread', icon: 'notifications', tone: 'accent', title: `${unread} unread notification${unread === 1 ? '' : 's'}`, subtitle: 'Updates on requests, reminders and announcements', href: '/notifications' });

  const heroTeam = !can.attendance && can.hr && hr.data?.attendance
    ? <TeamBar summary={hr.data.attendance} headcount={hr.data.headcount} dark />
    : !can.attendance && can.hr ? <Skeleton height={60} style={{ backgroundColor: 'rgba(255,255,255,0.1)' }} /> : undefined;

  const hero = (
    <HomeHero name={name} organization={m?.organization.name ?? ''} unread={unread} today={today.data} features={m?.features ?? []}
      attendance={can.attendance} card={wide}>{heroTeam}</HomeHero>
  );

  const leave = can.leave ? (
    <Section title="Your leave" action={{ label: 'All leave', href: '/leave' }}>
      {balances.isLoading ? <Skeleton height={100} /> : balances.data && balances.data.length > 0 ? <LeaveRings balances={balances.data} />
        : <T muted>No leave balances yet.</T>}
    </Section>
  ) : null;

  const needsYou = (
    <Section title="Needs you">
      <Card padded={false}>
        {me.isLoading ? <View style={{ padding: spacing.lg }}><Skeleton /></View> : needs.length === 0 ? (
          <ListRow title="You’re all set for today" subtitle="Nothing is waiting on you." left={<IconBadge icon="checkmark-circle" tone="success" size={38} />} last />
        ) : needs.map((n, i) => (
          <ListRow key={n.key} title={n.title} subtitle={n.subtitle || undefined} left={<IconBadge icon={n.icon} tone={n.tone} size={38} />}
            onPress={() => router.push(n.href)} last={i === needs.length - 1} />
        ))}
      </Card>
    </Section>
  );

  const team = can.attendance && can.hr && hr.data?.attendance ? (
    <Section title="Team today" action={can.hrAttendance ? { label: 'Attendance', href: '/hr/attendance' } : undefined}>
      <Card><TeamBar summary={hr.data.attendance} headcount={hr.data.headcount} /></Card>
    </Section>
  ) : null;

  const away = can.hr && hr.data && hr.data.onLeaveToday.length > 0 ? (
    <Section title="Away today">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.md }}>
        {hr.data.onLeaveToday.map((l) => (
          <View key={l.employeeId} style={{ alignItems: 'center', width: 76 }}>
            <Avatar name={l.employeeName} size={52} />
            <T v="small" numberOfLines={1} style={{ marginTop: 6, fontWeight: '600' }}>{l.employeeName.split(' ')[0]}</T>
            <T v="caption" muted numberOfLines={1}>{l.isHalfDay ? 'Half day' : l.from === l.to ? 'Today' : `Till ${formatDate(l.to, { year: false })}`}</T>
          </View>
        ))}
      </ScrollView>
    </Section>
  ) : null;

  const anyShortcut = can.payslips || can.holidays || can.tasks || can.people || can.wall || can.hrEmployees;
  const shortcutRow = anyShortcut ? (
    <Section title="Shortcuts">
      <Shortcuts payslips={can.payslips} holidays={can.holidays} tasks={can.tasks} people={can.people} wall={can.wall}
        employees={can.hrEmployees} headcount={hr.data?.headcount} />
    </Section>
  ) : null;

  const comingUp = upcoming.length > 0 ? (
    <Section title="Coming up">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
        {upcoming.map((c) => (
          <View key={`${c.employeeId}${c.kind}`} style={[styles.chip, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Avatar name={c.name} size={34} />
            <View>
              <T v="small" style={{ fontWeight: '700' }} numberOfLines={1}>{c.name.split(' ')[0]}</T>
              <T v="caption" muted>{c.kind === 'Birthday' ? 'Birthday' : `${c.years} yr${c.years === 1 ? '' : 's'}`}, {formatDate(c.date, { year: false })}</T>
            </View>
          </View>
        ))}
      </ScrollView>
    </Section>
  ) : null;

  const pad = wide ? spacing.xxl : spacing.lg;
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xxxl }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={wide ? colors.accent : '#FFFFFF'} colors={[colors.accent]} progressBackgroundColor={colors.surface} />}
    >
      {/* Navy shows when pulling down past the top on a phone, so the hero never looks cut off. */}
      {!wide ? <View style={{ position: 'absolute', top: -1000, left: 0, right: 0, height: 1000, backgroundColor: day.night }} /> : null}
      {wide ? (
        <View style={[styles.wide, { padding: pad, paddingTop: insets.top + pad }]}>
          {/* The workday stays in view on the left; everything else reads down the right. */}
          <View style={{ flex: 0.9, minWidth: 0 }}>{hero}</View>
          <View style={{ flex: 1, minWidth: 0, marginTop: -spacing.xxl }}>
            {leave}
            {needsYou}
            {team}
            {away}
            {shortcutRow}
            {comingUp}
          </View>
        </View>
      ) : (
        <>
          {hero}
          <View style={{ paddingHorizontal: pad }}>
            {leave}
            {needsYou}
            {team}
            {away}
            {shortcutRow}
            {comingUp}
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wide: { flexDirection: 'row', gap: spacing.xxl, alignItems: 'flex-start', width: '100%', maxWidth: CONTENT_MAX + 120, alignSelf: 'center' },
  sectionHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: spacing.md },
  chip: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 8, paddingLeft: 8, paddingRight: 14, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth },
});
