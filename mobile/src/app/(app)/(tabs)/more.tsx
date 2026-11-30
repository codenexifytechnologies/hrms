import Constants from 'expo-constants';
import { router, type Href } from 'expo-router';
import { View } from 'react-native';
import { useAuth } from '@/auth/AuthProvider';
import { useFeedback } from '@/components/Feedback';
import { PageHeader } from '@/components/PageHeader';
import { Card, Grid, IconBadge, ListRow, LoadingCards, Pill, Screen, Segmented, SectionTitle, T, type IconName, type Tone } from '@/components/ui';
import { ProfileHero } from '@/features/profile/ProfileHero';
import { capabilities } from '@/lib/access';
import { useMe } from '@/lib/queries';
import { webLinks } from '@/lib/webPortal';
import { spacing } from '@/theme/theme';
import { useTheme, type Appearance } from '@/theme/ThemeProvider';

type Item = { icon: IconName; tone: Tone; title: string; subtitle?: string; href: Href; show: boolean; badge?: number };

function Section({ title, items }: { title: string; items: Item[] }) {
  const visible = items.filter((i) => i.show);
  if (visible.length === 0) return null;
  return (
    <View>
      <SectionTitle>{title}</SectionTitle>
      <Card padded={false}>
        {visible.map((i, idx) => (
          <ListRow key={i.title} title={i.title} subtitle={i.subtitle} left={<IconBadge icon={i.icon} tone={i.tone} size={36} />}
            right={i.badge ? <Pill label={String(i.badge)} tone="danger" /> : undefined} onPress={() => router.push(i.href)} last={idx === visible.length - 1} />
        ))}
      </Card>
    </View>
  );
}

export default function More() {
  const me = useMe();
  const { signOut } = useAuth();
  const { appearance, setAppearance, sizeClass } = useTheme();
  const { confirm } = useFeedback();
  const can = capabilities(me.data);
  const hasWebSetup = webLinks(me.data).some((l) => l.show);

  const sections = [
    {
      title: 'My work', items: [
        { icon: 'checkbox-outline', tone: 'accent', title: 'My tasks', subtitle: 'To-dos assigned to you', href: '/tasks', show: can.tasks },
        { icon: 'sunny-outline', tone: 'warning', title: 'Holidays', subtitle: 'This year’s holiday calendar', href: '/holidays', show: can.holidays },
        { icon: 'trophy-outline', tone: 'warning', title: 'Leaderboard', subtitle: 'Punctuality points and badges', href: '/leaderboard', show: can.leaderboard },
        { icon: 'airplane-outline', tone: 'info', title: 'Travel', subtitle: 'Request and track business trips', href: '/travel', show: can.travel },
        { icon: 'person-add-outline', tone: 'success', title: 'Onboarding tasks', subtitle: 'For new joiners you help', href: '/onboarding', show: can.onboarding },
        { icon: 'laptop-outline', tone: 'neutral', title: 'My assets', subtitle: 'Equipment issued to you', href: '/assets', show: can.assets },
        { icon: 'create-outline', tone: 'warning', title: 'Letters to sign', subtitle: 'Accept letters electronically', href: '/sign', show: can.sign },
      ] as Item[],
    },
    {
      title: 'Pay & benefits', items: [
        { icon: 'wallet-outline', tone: 'success', title: 'Payslips', subtitle: 'Monthly pay and deductions', href: '/payslips', show: can.payslips },
        { icon: 'receipt-outline', tone: 'accent', title: 'Expenses', subtitle: 'Claim work costs with a receipt photo', href: '/expenses', show: can.expenses },
        { icon: 'calculator-outline', tone: 'info', title: 'My tax', subtitle: 'Declaration, regime and Form 16', href: '/tax', show: can.tax },
        { icon: 'gift-outline', tone: 'danger', title: 'My benefits', subtitle: 'Insurance, allowances and perks', href: '/benefits', show: can.benefits },
      ] as Item[],
    },
    {
      title: 'Growth', items: [
        { icon: 'flag-outline', tone: 'accent', title: 'Goals', subtitle: 'OKRs and progress check-ins', href: '/goals', show: can.goals },
        { icon: 'clipboard-outline', tone: 'info', title: 'Reviews', subtitle: 'Self and manager reviews', href: '/reviews', show: can.reviews },
        { icon: 'chatbubble-ellipses-outline', tone: 'success', title: 'Feedback', subtitle: 'Give, ask for and read feedback', href: '/feedback-hub', show: can.feedbackHub },
        { icon: 'people-circle-outline', tone: 'warning', title: 'One-on-ones', subtitle: 'Agenda, actions and notes', href: '/one-on-ones', show: can.oneOnOnes },
        { icon: 'construct-outline', tone: 'neutral', title: 'My skills', subtitle: 'Rate yourself, see gaps', href: '/skills', show: can.skills },
      ] as Item[],
    },
    {
      title: 'Manager', items: [
        { icon: 'trending-up-outline', tone: 'success', title: 'Promotions', subtitle: 'Propose new titles and salaries', href: '/promotions', show: can.promotions },
        { icon: 'clipboard-outline', tone: 'warning', title: 'Improvement plans', subtitle: 'Objectives, support and check-ins', href: '/pips', show: can.pips },
        { icon: 'cash-outline', tone: 'accent', title: 'Salary revisions', subtitle: 'Plan raises within the budget', href: '/compensation', show: can.compensation },
      ] as Item[],
    },
    {
      title: 'Company', items: [
        { icon: 'people-outline', tone: 'accent', title: 'People', subtitle: 'Find colleagues', href: '/people', show: can.people },
        { icon: 'chatbubbles-outline', tone: 'info', title: 'Social wall', subtitle: 'News, praise and polls', href: '/wall', show: can.wall },
        { icon: 'diamond-outline', tone: 'accent', title: 'Our values', subtitle: 'Shout-outs for colleagues', href: '/values', show: can.values },
        { icon: 'clipboard-outline', tone: 'success', title: 'Surveys', subtitle: 'Share your views', href: '/surveys', show: can.surveys },
        { icon: 'eye-off-outline', tone: 'neutral', title: 'Anonymous feedback', subtitle: 'Tell HR without your name', href: '/anonymous-feedback', show: can.anonymousFeedback },
      ] as Item[],
    },
    {
      title: 'HR', items: [
        { icon: 'id-card-outline', tone: 'accent', title: 'Employees', subtitle: 'Directory and profiles', href: '/hr/employees', show: can.hrEmployees },
        { icon: 'stats-chart-outline', tone: 'success', title: 'Attendance', subtitle: 'Who is in today', href: '/hr/attendance', show: can.hrAttendance },
        { icon: 'calendar-number-outline', tone: 'warning', title: 'Leave requests', subtitle: 'Everyone’s requests', href: '/hr/leave', show: can.hrLeave },
        { icon: 'person-circle-outline', tone: 'info', title: 'Profile requests', subtitle: 'Corrections employees asked for', href: '/hr/profile-requests', show: can.hrProfileRequests },
        { icon: 'git-network-outline', tone: 'accent', title: 'Org chart', subtitle: 'Who reports to whom', href: '/hr/org-chart', show: can.hrOrgChart },
        { icon: 'person-add-outline', tone: 'success', title: 'Onboarding', subtitle: 'New joiners’ plans', href: '/hr/onboarding', show: can.hrOnboarding },
        { icon: 'exit-outline', tone: 'danger', title: 'Exits', subtitle: 'Resignations and notice periods', href: '/hr/exits', show: can.hrExits },
        { icon: 'camera-outline', tone: 'neutral', title: 'Clock-in photos', subtitle: 'Selfie punches by day', href: '/hr/selfies', show: can.hrSelfies },
        { icon: 'cash-outline', tone: 'success', title: 'Payroll', subtitle: 'Monthly runs and totals', href: '/hr/payroll', show: can.hrPayroll },
        { icon: 'receipt-outline', tone: 'accent', title: 'Expense claims', subtitle: 'Approve and pay claims', href: '/hr/expenses', show: can.hrExpenses },
        { icon: 'airplane-outline', tone: 'info', title: 'Travel desk', subtitle: 'Book and close trips', href: '/hr/travel', show: can.hrTravel },
        { icon: 'laptop-outline', tone: 'neutral', title: 'Asset register', subtitle: 'Assign and take back equipment', href: '/hr/assets', show: can.hrAssets },
        { icon: 'stats-chart-outline', tone: 'accent', title: 'People analytics', subtitle: 'Headcount, attrition, tenure', href: '/hr/analytics', show: can.hrAnalytics },
        { icon: 'bar-chart-outline', tone: 'success', title: 'Survey results', subtitle: 'What employees said', href: '/hr/surveys', show: can.hrSurveys },
        { icon: 'mail-unread-outline', tone: 'warning', title: 'Feedback inbox', subtitle: 'Anonymous messages to HR', href: '/hr/feedback', show: can.hrFeedback },
      ] as Item[],
    },
    {
      title: 'Administration', items: [
        { icon: 'business-outline', tone: 'accent', title: 'Company profile', subtitle: 'Contact, legal and address details', href: '/admin/profile', show: can.adminProfile },
        { icon: 'people-outline', tone: 'info', title: 'Users', subtitle: 'Who can sign in, and their roles', href: '/admin/users', show: can.adminUsers },
        { icon: 'card-outline', tone: 'success', title: 'Subscription', subtitle: 'Plan, limits and renewal', href: '/admin/subscription', show: can.adminSubscription },
        { icon: 'receipt-outline', tone: 'warning', title: 'Invoices', subtitle: 'Bills and PDFs', href: '/admin/billing', show: can.adminBilling },
        { icon: 'list-outline', tone: 'neutral', title: 'Audit trail', subtitle: 'Who changed what', href: '/admin/audit', show: can.adminAudit },
        { icon: 'help-buoy-outline', tone: 'danger', title: 'Support', subtitle: 'Tickets with Codenexify', href: '/admin/support', show: can.adminSupport },
        { icon: 'globe-outline', tone: 'neutral', title: 'Set up on the website', subtitle: 'Roles, leave policy, shifts, reports…', href: '/admin/web', show: hasWebSetup },
      ] as Item[],
    },
    {
      title: 'Account', items: [
        { icon: 'person-outline', tone: 'accent', title: 'My personal details', subtitle: 'Ask HR to correct them', href: '/profile', show: can.profile },
        { icon: 'notifications-outline', tone: 'info', title: 'Notifications', href: '/notifications', show: true, badge: me.data?.badges.unreadNotifications },
        { icon: 'phone-portrait-outline', tone: 'neutral', title: 'Signed-in devices', subtitle: 'See and sign out other phones', href: '/devices', show: true },
        { icon: 'key-outline', tone: 'neutral', title: 'Change password', href: '/password', show: true },
      ] as Item[],
    },
  ];

  const ask = async () => {
    if (await confirm({ title: 'Sign out?', message: 'You’ll need your password to sign in again on this device.', confirm: 'Sign out', danger: true })) await signOut();
  };

  return (
    <View style={{ flex: 1 }}>
      <PageHeader title="More" />
      <Screen onRefresh={() => me.refetch()} refreshing={me.isRefetching}>
        {me.data ? (
          <View style={{ maxWidth: 760, width: '100%', alignSelf: 'center' }}>
            <ProfileHero me={me.data} actions={[
              { icon: 'person-outline', label: 'My details', href: '/profile', show: can.profile },
              { icon: 'wallet-outline', label: 'Payslips', href: '/payslips', show: can.payslips },
              { icon: 'calendar-outline', label: 'Leave', href: '/leave', show: can.leave },
              { icon: 'time-outline', label: 'Attendance', href: '/time', show: can.attendance },
            ]} />
          </View>
        ) : <Card><LoadingCards count={1} /></Card>}

        {sizeClass === 'compact'
          ? sections.map((s) => <Section key={s.title} title={s.title} items={s.items} />)
          : <Grid columns={2} min={2} gap={spacing.lg}>{sections.filter((s) => s.items.some((i) => i.show)).map((s) => <Section key={s.title} title={s.title} items={s.items} />)}</Grid>}

        <SectionTitle>Appearance</SectionTitle>
        <View style={{ maxWidth: 420 }}>
          <Segmented<Appearance> value={appearance} onChange={setAppearance}
            options={[{ value: 'system', label: 'System' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
        </View>

        <View style={{ marginTop: spacing.xxl }}>
          <Card padded={false}>
            <ListRow title="Sign out" left={<IconBadge icon="log-out-outline" tone="danger" size={36} />} onPress={ask} chevron={false} last />
          </Card>
        </View>
        <T v="caption" muted center style={{ marginTop: spacing.xl }}>Codenexify HRMS · version {Constants.expoConfig?.version ?? '1.0.0'}</T>
      </Screen>
    </View>
  );
}
