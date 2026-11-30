import type { Href } from 'expo-router';

/**
 * Notification links point at web-portal pages (e.g. "/me/travel/12"); this maps them to the matching app screen.
 * Used by the Notifications list and when a push notification is tapped. Unknown links return null.
 */
export function appRoute(link: string | null | undefined): Href | null {
  if (!link) return null;
  const path = link.split(/[?#]/)[0].toLowerCase().replace(/\/+$/, '');
  const id = (prefix: string) => {
    const m = path.match(new RegExp(`^${prefix}/(\\d+)$`));
    return m ? m[1] : null;
  };
  const withId = (prefix: string, pathname: string, list: Href): Href => {
    const v = id(prefix);
    return v ? ({ pathname, params: { id: v } } as Href) : list;
  };

  if (path.includes('/approvals')) return '/approvals';
  if (path.startsWith('/me/leave')) return '/leave';
  if (path.startsWith('/me/attendance')) return '/time';
  if (path.startsWith('/me/payslips')) return '/payslips';
  if (path.startsWith('/me/tasks')) return '/tasks';
  if (path.startsWith('/me/wall')) return '/wall';
  if (path.startsWith('/me/benefits')) return '/benefits';
  if (path.startsWith('/me/expenses')) return withId('/me/expenses', '/expenses/[id]', '/expenses');
  if (path.startsWith('/me/feedback-hub')) return '/feedback-hub';
  if (path.startsWith('/me/goals')) return withId('/me/goals', '/goals/[id]', '/goals');
  if (path.startsWith('/me/one-on-ones')) return withId('/me/one-on-ones', '/one-on-ones/[id]', '/one-on-ones');
  if (path.startsWith('/me/pips')) return withId('/me/pips', '/pips/[id]', '/pips');
  if (path.startsWith('/me/promotions')) return withId('/me/promotions', '/promotions/[id]', '/promotions');
  if (path.startsWith('/me/reviews')) return withId('/me/reviews', '/reviews/[id]', '/reviews');
  if (path.startsWith('/me/compensation')) return withId('/me/compensation', '/compensation/[id]', '/compensation');
  if (path.startsWith('/me/values')) return '/values';
  if (path.startsWith('/me/onboarding')) return '/onboarding';
  if (path.startsWith('/me/assets')) return '/assets';
  if (path.startsWith('/me/sign')) return withId('/me/sign', '/sign/[id]', '/sign');
  if (path.startsWith('/me/travel')) return withId('/me/travel', '/travel/[id]', '/travel');
  if (path.startsWith('/me/surveys')) return '/surveys';
  if (path.startsWith('/me/profile')) return '/profile';
  if (path.startsWith('/org/leave')) return '/hr/leave';
  if (path.startsWith('/org/attendance')) return '/approvals'; // overtime claims
  if (path.startsWith('/org/expenses')) return withId('/org/expenses', '/hr/expenses/[id]', '/hr/expenses');
  if (path.startsWith('/org/travel')) return withId('/org/travel', '/hr/travel/[id]', '/hr/travel');
  if (path.startsWith('/org/promotions')) return withId('/org/promotions', '/promotions/[id]', '/promotions');
  if (path.startsWith('/org/employees/requests')) return '/hr/profile-requests';
  if (path.startsWith('/org/feedback')) return '/hr/feedback';
  if (path.startsWith('/org/exits')) return '/hr/exits';
  if (path.startsWith('/org/onboarding')) return '/hr/onboarding';
  if (path.startsWith('/org/support')) return '/admin/support';
  return null;
}
