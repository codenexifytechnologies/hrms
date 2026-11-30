import * as Linking from 'expo-linking';
import type { IconName } from '@/components/ui';
import { F, P, can, has } from './access';
import { session } from './api';
import type { Me } from './types';

/**
 * Setup screens that are kept on the website (big forms, tables and designers that don't fit a phone). The app links to
 * them in the browser, shown only when the web portal's own menu would show them (same feature + permission).
 * The browser has its own sign-in, separate from the app's.
 */
export type WebLink = { icon: IconName; title: string; subtitle: string; path: string; show: boolean };

export function webLinks(me: Me | undefined): WebLink[] {
  const f = (code: string) => has(me, code);
  const p = (perm: string) => can(me, perm);
  return [
    { icon: 'shield-checkmark-outline', title: 'Roles & permissions', subtitle: 'Who can do what', path: '/org/roles', show: p(P.rolesManage) },
    { icon: 'people-outline', title: 'Add or edit users', subtitle: 'Logins, roles, deactivation', path: '/org/users', show: p('org.users.manage') },
    { icon: 'key-outline', title: 'Sign-in options', subtitle: 'Single sign-on and mobile OTP', path: '/org/security', show: p(P.securityManage) && (f(F.sso) || f(F.mobileOtp)) },
    { icon: 'business-outline', title: 'Organization structure', subtitle: 'Branches, departments, titles', path: '/org/structure', show: p(P.structureManage) },
    { icon: 'calendar-outline', title: 'Leave & holiday setup', subtitle: 'Leave types, policies, holidays', path: '/org/leave', show: f(F.leave) && p(P.leaveManage) },
    { icon: 'time-outline', title: 'Shifts', subtitle: 'Shift timings and rosters', path: '/org/shifts', show: f(F.shifts) && p(P.attendanceManage) },
    { icon: 'location-outline', title: 'Office locations', subtitle: 'Geo-fences for GPS attendance', path: '/org/attendance/locations', show: f(F.gps) && p(P.attendanceManage) },
    { icon: 'cash-outline', title: 'Run payroll', subtitle: 'Process, finalize and pay', path: '/org/payroll', show: f(F.payroll) && p('org.payroll.manage') },
    { icon: 'gift-outline', title: 'Perks & benefits setup', subtitle: 'Plans, eligibility, members', path: '/org/benefits', show: f(F.benefits) && p(P.benefitsManage) },
    { icon: 'mail-outline', title: 'Letters', subtitle: 'Templates and issued letters', path: '/org/letters', show: f(F.letters) && p(P.lettersManage) },
    { icon: 'enter-outline', title: 'Pre-boarding', subtitle: 'Welcome links for new hires', path: '/org/preboarding', show: f(F.preboarding) && p(P.preboardingManage) },
    { icon: 'grid-outline', title: 'Headcount planning', subtitle: 'Positions and hiring plans', path: '/org/headcount', show: f(F.headcount) && p(P.headcountManage) },
    { icon: 'clipboard-outline', title: 'Review cycles', subtitle: 'Create and run review cycles', path: '/org/reviews', show: f(F.reviews) && p(P.reviewsManage) },
    { icon: 'construct-outline', title: 'Skills catalogue', subtitle: 'Skills and job requirements', path: '/org/skills', show: f(F.skills) && p(P.skillsManage) },
    { icon: 'diamond-outline', title: 'Core values', subtitle: 'Company values', path: '/org/values', show: f(F.values) && p(P.valuesManage) },
    { icon: 'trending-up-outline', title: 'Salary revision cycles', subtitle: 'Budgets and guidelines', path: '/org/compensation', show: f(F.compensation) && p(P.compensationManage) },
    { icon: 'bar-chart-outline', title: 'HR reports', subtitle: 'Standard reports and exports', path: '/org/reports', show: f(F.reportsBasic) && p(P.reportsView) },
    { icon: 'build-outline', title: 'Report builder', subtitle: 'Design your own reports', path: '/org/report-builder', show: f(F.reportBuilder) && p(P.reportBuilder) },
    { icon: 'flash-outline', title: 'Automation', subtitle: 'Workflow rules', path: '/org/workflows', show: f(F.workflow) && p(P.workflowsManage) },
    { icon: 'notifications-outline', title: 'Reminder rules', subtitle: 'Automatic reminders', path: '/org/reminders', show: f(F.notificationsAdvanced) && p(P.notificationRulesManage) },
  ];
}

/** Opens a web-portal page in the browser. */
export const openWebPortal = (path: string) => Linking.openURL(`${session.server}${path}`);
