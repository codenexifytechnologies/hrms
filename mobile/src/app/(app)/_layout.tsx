import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { usePushNotifications } from '@/lib/push';
import { capabilities } from '@/lib/access';
import { useMe, usePrefetchAttendance } from '@/lib/queries';
import { useTheme } from '@/theme/ThemeProvider';

export const unstable_settings = { anchor: '(tabs)' };

/** Signed-in area: the tab navigator plus detail screens pushed on top of it. */
export default function AppLayout() {
  const { colors, setBrandColor } = useTheme();
  const me = useMe();
  usePushNotifications();
  usePrefetchAttendance(capabilities(me.data).attendance);

  // Each company's own brand colour (from the HRMS company profile) tints the app.
  useEffect(() => {
    setBrandColor(me.data?.organization.brandColor ?? null);
  }, [me.data?.organization.brandColor, setBrandColor]);

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.text,
        headerTitleStyle: { fontWeight: '700' },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.background },
        headerBackButtonDisplayMode: 'minimal',
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="leave-apply" options={{ title: 'Apply for leave', presentation: 'modal' }} />
      <Stack.Screen name="payslips/index" options={{ title: 'Payslips' }} />
      <Stack.Screen name="payslips/[id]" options={{ title: 'Payslip' }} />
      <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
      <Stack.Screen name="tasks" options={{ title: 'My tasks' }} />
      <Stack.Screen name="holidays" options={{ title: 'Holidays' }} />
      <Stack.Screen name="people" options={{ title: 'People' }} />
      <Stack.Screen name="wall" options={{ title: 'Social wall' }} />
      <Stack.Screen name="devices" options={{ title: 'Signed-in devices' }} />
      <Stack.Screen name="password" options={{ title: 'Change password' }} />
      <Stack.Screen name="hr/employees" options={{ title: 'Employees' }} />
      <Stack.Screen name="hr/employee/[id]" options={{ title: 'Employee' }} />
      <Stack.Screen name="hr/attendance" options={{ title: 'Attendance today' }} />
      <Stack.Screen name="hr/leave" options={{ title: 'Leave requests' }} />
      {/* Self-service modules (as in the web portal's employee menu) */}
      <Stack.Screen name="leaderboard" options={{ title: 'Leaderboard' }} />
      <Stack.Screen name="tax" options={{ title: 'My tax' }} />
      <Stack.Screen name="expenses/index" options={{ title: 'Expenses' }} />
      <Stack.Screen name="expenses/new" options={{ title: 'New claim', presentation: 'modal' }} />
      <Stack.Screen name="expenses/[id]" options={{ title: 'Claim' }} />
      <Stack.Screen name="benefits" options={{ title: 'My benefits' }} />
      <Stack.Screen name="reviews/index" options={{ title: 'Reviews' }} />
      <Stack.Screen name="reviews/[id]" options={{ title: 'Review' }} />
      <Stack.Screen name="feedback-hub" options={{ title: 'Feedback' }} />
      <Stack.Screen name="one-on-ones/index" options={{ title: 'One-on-ones' }} />
      <Stack.Screen name="one-on-ones/[id]" options={{ title: '1:1' }} />
      <Stack.Screen name="skills/index" options={{ title: 'My skills' }} />
      <Stack.Screen name="skills/[employeeId]" options={{ title: 'Skills' }} />
      <Stack.Screen name="sign/index" options={{ title: 'Letters to sign' }} />
      <Stack.Screen name="sign/[id]" options={{ title: 'Letter' }} />
      <Stack.Screen name="travel/index" options={{ title: 'Travel' }} />
      <Stack.Screen name="travel/new" options={{ title: 'Request a trip', presentation: 'modal' }} />
      <Stack.Screen name="travel/[id]" options={{ title: 'Trip' }} />
      <Stack.Screen name="onboarding" options={{ title: 'Onboarding tasks' }} />
      <Stack.Screen name="assets" options={{ title: 'My assets' }} />
      <Stack.Screen name="surveys/index" options={{ title: 'Surveys' }} />
      <Stack.Screen name="surveys/[id]" options={{ title: 'Survey' }} />
      <Stack.Screen name="goals/index" options={{ title: 'Goals' }} />
      <Stack.Screen name="goals/[id]" options={{ title: 'Goal' }} />
      <Stack.Screen name="goals/edit" options={{ title: 'Goal', presentation: 'modal' }} />
      <Stack.Screen name="values" options={{ title: 'Our values' }} />
      <Stack.Screen name="anonymous-feedback" options={{ title: 'Anonymous feedback' }} />
      {/* Managers' tools and profile corrections */}
      <Stack.Screen name="promotions/index" options={{ title: 'Promotions' }} />
      <Stack.Screen name="promotions/new" options={{ title: 'Propose a promotion', presentation: 'modal' }} />
      <Stack.Screen name="promotions/[id]" options={{ title: 'Promotion' }} />
      <Stack.Screen name="pips/index" options={{ title: 'Improvement plans' }} />
      <Stack.Screen name="pips/edit" options={{ title: 'Improvement plan', presentation: 'modal' }} />
      <Stack.Screen name="pips/[id]" options={{ title: 'Improvement plan' }} />
      <Stack.Screen name="compensation/index" options={{ title: 'Salary revisions' }} />
      <Stack.Screen name="compensation/[id]" options={{ title: 'Salary revision' }} />
      <Stack.Screen name="profile" options={{ title: 'My personal details' }} />
      <Stack.Screen name="hr/profile-requests" options={{ title: 'Profile requests' }} />
      {/* HR operations */}
      <Stack.Screen name="hr/expenses/index" options={{ title: 'Expense claims' }} />
      <Stack.Screen name="hr/expenses/[id]" options={{ title: 'Claim' }} />
      <Stack.Screen name="hr/travel/index" options={{ title: 'Travel desk' }} />
      <Stack.Screen name="hr/travel/[id]" options={{ title: 'Trip' }} />
      <Stack.Screen name="hr/selfies" options={{ title: 'Clock-in photos' }} />
      <Stack.Screen name="hr/feedback/index" options={{ title: 'Feedback inbox' }} />
      <Stack.Screen name="hr/feedback/[id]" options={{ title: 'Anonymous feedback' }} />
      <Stack.Screen name="hr/surveys/index" options={{ title: 'Survey results' }} />
      <Stack.Screen name="hr/surveys/[id]" options={{ title: 'Results' }} />
      <Stack.Screen name="hr/assets/index" options={{ title: 'Asset register' }} />
      <Stack.Screen name="hr/assets/[id]" options={{ title: 'Asset' }} />
      <Stack.Screen name="hr/onboarding/index" options={{ title: 'Onboarding' }} />
      <Stack.Screen name="hr/onboarding/[id]" options={{ title: 'Onboarding plan' }} />
      <Stack.Screen name="hr/exits/index" options={{ title: 'Exits' }} />
      <Stack.Screen name="hr/exits/[id]" options={{ title: 'Exit' }} />
      <Stack.Screen name="hr/payroll/index" options={{ title: 'Payroll' }} />
      <Stack.Screen name="hr/payroll/[id]" options={{ title: 'Payroll run' }} />
      <Stack.Screen name="hr/org-chart" options={{ title: 'Org chart' }} />
      <Stack.Screen name="hr/analytics" options={{ title: 'People analytics' }} />
      <Stack.Screen name="admin/profile" options={{ title: 'Company profile' }} />
      <Stack.Screen name="admin/users" options={{ title: 'Users' }} />
      <Stack.Screen name="admin/subscription" options={{ title: 'Subscription' }} />
      <Stack.Screen name="admin/billing" options={{ title: 'Invoices' }} />
      <Stack.Screen name="admin/audit" options={{ title: 'Audit trail' }} />
      <Stack.Screen name="admin/support/index" options={{ title: 'Support' }} />
      <Stack.Screen name="admin/support/[id]" options={{ title: 'Support ticket' }} />
      <Stack.Screen name="admin/web" options={{ title: 'Set up on the website' }} />
    </Stack>
  );
}
