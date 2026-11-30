import type { Me } from './types';

/** Feature codes and permission codes from the server catalog (kept in sync with PermissionCatalog/FeatureCatalog). */
export const F = {
  coreHr: 'CORE_HR', leave: 'LEAVE', attendance: 'ATTENDANCE', overtime: 'OVERTIME', payroll: 'PAYROLL', selfService: 'ESS',
  wall: 'SOCIAL_WALL', workflow: 'WORKFLOW_AUTOMATION',
  leaderboard: 'ATTENDANCE_GAMIFICATION', tax: 'EMPLOYEE_TAX', expenses: 'EXPENSES', benefits: 'BENEFITS', reviews: 'PERFORMANCE_REVIEWS',
  feedbackHub: 'CONTINUOUS_FEEDBACK', oneOnOne: 'ONE_ON_ONE', skills: 'SKILLS', esign: 'ESIGN', travel: 'TRAVEL_DESK', onboarding: 'ONBOARDING_ADVANCED',
  assets: 'ASSETS', surveys: 'PULSE_SURVEYS', goals: 'OKR_GOALS', values: 'CORE_VALUES', anonymousFeedback: 'ANONYMOUS_FEEDBACK',
  promotions: 'PROMOTIONS', pip: 'PIP', compensation: 'COMPENSATION_PLANS',
  exits: 'EMPLOYEE_EXIT', analytics: 'PEOPLE_ANALYTICS', selfies: 'SELFIE_CLOCKIN',
  letters: 'DOCUMENTS_LETTERS', reportsBasic: 'REPORTS_BASIC', shifts: 'SHIFTS', gps: 'GPS_ATTENDANCE', notificationsAdvanced: 'NOTIFICATIONS_ADVANCED',
  sso: 'SSO', mobileOtp: 'MOBILE_OTP', reportBuilder: 'CUSTOM_REPORT_BUILDER', headcount: 'HEADCOUNT_PLANNING', preboarding: 'PREBOARDING',
} as const;

export const P = {
  dashboard: 'org.dashboard.view', employeesView: 'org.employees.view', attendanceView: 'org.attendance.view',
  attendanceManage: 'org.attendance.manage', leaveManage: 'org.leave.manage',
  employeesManage: 'org.employees.manage', promotionsManage: 'org.promotions.manage', pipManage: 'org.pip.manage', expensesManage: 'org.expenses.manage',
  travelManage: 'org.travel.manage', exitManage: 'org.exit.manage', payrollView: 'org.payroll.view', assetsManage: 'org.assets.manage',
  surveysManage: 'org.surveys.manage', feedbackManage: 'org.feedback.manage', analyticsView: 'org.analytics.view', onboardingManage: 'org.onboarding.manage',
  profileView: 'org.profile.view', usersView: 'org.users.view', subscriptionView: 'org.subscription.view', billingManage: 'org.billing.manage',
  auditView: 'org.audit.view', supportTickets: 'org.support.tickets', rolesManage: 'org.roles.manage', securityManage: 'org.security.manage',
  notificationRulesManage: 'org.notifications.manage', structureManage: 'org.structure.manage', lettersManage: 'org.letters.manage',
  preboardingManage: 'org.preboarding.manage', headcountManage: 'org.headcount.manage', reportsView: 'org.reports.view', reportBuilder: 'org.reports.build',
  workflowsManage: 'org.workflows.manage', reviewsManage: 'org.reviews.manage', skillsManage: 'org.skills.manage', valuesManage: 'org.values.manage',
  compensationManage: 'org.compensation.manage', benefitsManage: 'org.benefits.manage',
} as const;

export const has = (me: Me | undefined, feature: string) => !!me?.features.includes(feature);
export const can = (me: Me | undefined, permission: string) => !!me?.permissions.includes(permission);

/** What the signed-in person may see in the app (drives the menu and the home screen). */
export function capabilities(me: Me | undefined) {
  const employee = !!me?.employee;
  return {
    employee,
    manager: !!me?.employee?.isManager,
    attendance: employee && has(me, F.attendance),
    leave: employee && has(me, F.leave),
    payslips: employee && has(me, F.payroll),
    tasks: has(me, F.workflow),
    people: has(me, F.selfService),
    wall: has(me, F.wall),
    holidays: has(me, F.leave),
    approvals: !!me?.employee?.isManager || can(me, P.leaveManage) || can(me, P.attendanceManage) || (me?.badges.pendingApprovals ?? 0) > 0
      || (has(me, F.coreHr) && can(me, P.employeesManage)) || (has(me, F.promotions) && can(me, P.promotionsManage)),
    hr: can(me, P.dashboard),
    hrEmployees: has(me, F.coreHr) && can(me, P.employeesView),
    hrAttendance: has(me, F.attendance) && can(me, P.attendanceView),
    hrLeave: has(me, F.leave) && can(me, P.leaveManage),
    // Self-service modules, shown exactly when the web portal's menu shows them (most need an employee record).
    leaderboard: employee && has(me, F.leaderboard) && has(me, F.attendance),
    tax: employee && has(me, F.tax),
    expenses: employee && has(me, F.expenses),
    benefits: employee && has(me, F.benefits),
    reviews: employee && has(me, F.reviews),
    feedbackHub: employee && has(me, F.feedbackHub),
    oneOnOnes: employee && has(me, F.oneOnOne),
    skills: employee && has(me, F.skills),
    sign: employee && has(me, F.esign),
    travel: employee && has(me, F.travel),
    onboarding: employee && has(me, F.onboarding),
    assets: employee && has(me, F.assets),
    surveys: employee && has(me, F.surveys),
    goals: has(me, F.goals),
    values: has(me, F.values),
    anonymousFeedback: has(me, F.anonymousFeedback),
    // Phase 2: managers' tools, profile corrections and HR's decisions on them.
    promotions: has(me, F.promotions) && ((employee && !!me?.employee?.isManager) || can(me, P.promotionsManage)),
    pips: has(me, F.pip) && ((employee && !!me?.employee?.isManager) || can(me, P.pipManage)),
    compensation: employee && !!me?.employee?.isManager && has(me, F.compensation),
    profile: employee && has(me, F.selfService),
    hrProfileRequests: has(me, F.coreHr) && can(me, P.employeesManage),
    // Phase 3: HR operations (same feature + permission as the web portal's menu).
    hrExpenses: has(me, F.expenses) && can(me, P.expensesManage),
    hrTravel: has(me, F.travel) && can(me, P.travelManage),
    hrSelfies: has(me, F.selfies) && can(me, P.attendanceView),
    hrFeedback: has(me, F.anonymousFeedback) && can(me, P.feedbackManage),
    hrSurveys: has(me, F.surveys) && can(me, P.surveysManage),
    hrAssets: has(me, F.assets) && can(me, P.assetsManage),
    hrOnboarding: has(me, F.onboarding) && can(me, P.onboardingManage),
    hrExits: has(me, F.exits) && can(me, P.exitManage),
    hrPayroll: has(me, F.payroll) && can(me, P.payrollView),
    hrOrgChart: has(me, F.coreHr) && can(me, P.employeesView),
    hrAnalytics: has(me, F.analytics) && can(me, P.analyticsView),
    // Phase 4: administration (look-ups and support on the phone).
    adminProfile: can(me, P.profileView),
    adminUsers: can(me, P.usersView),
    adminSubscription: can(me, P.subscriptionView),
    adminBilling: can(me, P.billingManage),
    adminAudit: can(me, P.auditView),
    adminSupport: can(me, P.supportTickets),
  };
}
export type Capabilities = ReturnType<typeof capabilities>;
