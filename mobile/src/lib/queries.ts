import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { api } from './api';
import { useEffect } from 'react';
import { orgDate, setOrgOffset } from './orgTime';
import type {
  Approvals, AttendanceStatus, Celebration, Regularization, DeviceSession, DirectoryRow, EmployeeDetail, EmployeeRow, Holiday, HrAttendanceDay, HrDashboard, LeaveBalance,
  LeaveRequest, LeaveType, Lookup, Me, MyLeave, Notifications, Paged, Payslip, PayslipRow, Task, Today, WallPost,
} from './types';

export const keys = {
  me: ['me'] as const,
  today: ['attendance', 'today'] as const,
  balances: ['leave', 'balances'] as const,
  myLeave: ['leave', 'mine'] as const,
  leaveTypes: ['leave', 'types'] as const,
  approvals: (scope: string) => ['approvals', scope] as const,
  payslips: ['payslips'] as const,
  payslip: (id: number) => ['payslips', id] as const,
  notifications: ['notifications'] as const,
  tasks: (done: boolean) => ['tasks', done] as const,
  holidays: (year: number) => ['holidays', year] as const,
  directory: (search: string) => ['directory', search] as const,
  celebrations: ['celebrations'] as const,
  wall: ['wall'] as const,
  sessions: ['sessions'] as const,
  hrDashboard: ['hr', 'dashboard'] as const,
  hrEmployees: (search: string, status: string) => ['hr', 'employees', search, status] as const,
  hrEmployee: (id: number) => ['hr', 'employee', id] as const,
  hrAttendance: (date: string) => ['hr', 'attendance', date] as const,
  hrLeave: (status: string) => ['hr', 'leave', status] as const,
  hrLookups: ['hr', 'lookups'] as const,
};

// ------------------------------------------------------------------ reads

export const useMe = (enabled = true) => useQuery({ queryKey: keys.me, queryFn: () => api<Me>('/api/v1/me'), enabled, staleTime: 30_000 });
/** Today's attendance; also tells the app the organization's time zone (see orgTime). */
const fetchToday = async () => {
  const t = await api<Today>('/api/v1/me/attendance/today');
  setOrgOffset(t.utcOffsetMinutes);
  return t;
};
export const useToday = (enabled = true) => useQuery({ queryKey: keys.today, queryFn: fetchToday, enabled });
export const useBalances = (enabled = true) => useQuery({ queryKey: keys.balances, queryFn: () => api<LeaveBalance[]>('/api/v1/me/leave/balances'), enabled });
export const useMyLeave = (enabled = true) => useQuery({ queryKey: keys.myLeave, queryFn: () => api<MyLeave[]>('/api/v1/me/leave'), enabled });
export const useLeaveTypes = () => useQuery({ queryKey: keys.leaveTypes, queryFn: () => api<LeaveType[]>('/api/v1/me/leave/types'), staleTime: 10 * 60_000 });
export const useApprovals = (scope: 'mine' | 'all', enabled = true) =>
  useQuery({ queryKey: keys.approvals(scope), queryFn: () => api<Approvals>(`/api/v1/approvals?scope=${scope}`), enabled });
export const usePayslips = (enabled = true) => useQuery({ queryKey: keys.payslips, queryFn: () => api<PayslipRow[]>('/api/v1/me/payslips'), enabled });
export const usePayslip = (id: number) => useQuery({ queryKey: keys.payslip(id), queryFn: () => api<Payslip>(`/api/v1/me/payslips/${id}`) });
export const useNotifications = () => useQuery({ queryKey: keys.notifications, queryFn: () => api<Notifications>('/api/v1/me/notifications?page=1') });
export const useTasks = (done: boolean, enabled = true) => useQuery({ queryKey: keys.tasks(done), queryFn: () => api<Task[]>(`/api/v1/me/tasks?done=${done}`), enabled });
export const useHolidays = (year: number, enabled = true) => useQuery({ queryKey: keys.holidays(year), queryFn: () => api<Holiday[]>(`/api/v1/me/holidays?year=${year}`), staleTime: 60 * 60_000, enabled });
export const useCelebrations = (enabled = true) =>
  useQuery({ queryKey: keys.celebrations, queryFn: () => api<Celebration[]>('/api/v1/directory/celebrations?days=14'), enabled, staleTime: 10 * 60_000 });
export const useSessions = () => useQuery({ queryKey: keys.sessions, queryFn: () => api<DeviceSession[]>('/api/v1/me/sessions') });
export const useHrDashboard = (enabled = true) => useQuery({ queryKey: keys.hrDashboard, queryFn: () => api<HrDashboard>('/api/v1/hr/dashboard'), enabled });
export const useHrEmployee = (id: number) => useQuery({ queryKey: keys.hrEmployee(id), queryFn: () => api<EmployeeDetail>(`/api/v1/hr/employees/${id}`) });
export const useHrAttendance = (date: string) => useQuery({ queryKey: keys.hrAttendance(date), queryFn: () => api<HrAttendanceDay>(`/api/v1/hr/attendance?date=${date}`) });
export const useHrLookups = () =>
  useQuery({ queryKey: keys.hrLookups, queryFn: () => api<{ branches: Lookup[]; departments: Lookup[]; designations: Lookup[] }>('/api/v1/hr/employees/lookups'), staleTime: 10 * 60_000 });

const nextPage = <T,>(last: Paged<T>) => (last.page < last.totalPages ? last.page + 1 : undefined);

export const useDirectory = (search: string, enabled = true) =>
  useInfiniteQuery({
    queryKey: keys.directory(search),
    enabled,
    queryFn: ({ pageParam }) => api<Paged<DirectoryRow>>(`/api/v1/directory?page=${pageParam}&search=${encodeURIComponent(search)}`),
    initialPageParam: 1, getNextPageParam: nextPage,
  });

export const useWall = () =>
  useInfiniteQuery({
    queryKey: keys.wall,
    queryFn: ({ pageParam }) => api<Paged<WallPost>>(`/api/v1/wall?page=${pageParam}`),
    initialPageParam: 1, getNextPageParam: nextPage,
  });

export const useHrEmployees = (search: string, status: string) =>
  useInfiniteQuery({
    queryKey: keys.hrEmployees(search, status),
    queryFn: ({ pageParam }) =>
      api<Paged<EmployeeRow>>(`/api/v1/hr/employees?page=${pageParam}&search=${encodeURIComponent(search)}${status ? `&status=${status}` : ''}`),
    initialPageParam: 1, getNextPageParam: nextPage,
  });

export const useHrLeave = (status: string) =>
  useInfiniteQuery({
    queryKey: keys.hrLeave(status),
    queryFn: ({ pageParam }) => api<Paged<LeaveRequest>>(`/api/v1/hr/leave?page=${pageParam}&status=${status}`),
    initialPageParam: 1, getNextPageParam: nextPage,
  });

// ------------------------------------------------------------------ writes

/** A mutation that refreshes the given cached data once it succeeds. */
export function useAction<TVars, TResult = unknown>(fn: (v: TVars) => Promise<TResult>, invalidate: QueryKey[]) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => Promise.all(invalidate.map((k) => qc.invalidateQueries({ queryKey: k }))),
  });
}

export type AttendanceMonthDay = {
  date: string; status: AttendanceStatus; firstIn: string | null; lastOut: string | null; workedMinutes: number; lateMinutes: number; overtimeMinutes: number; isRegularized: boolean;
};
export type AttendanceMonth = { year: number; month: number; today: string; days: AttendanceMonthDay[]; totalWorkedMinutes: number; presentDays: number; lateDays: number };
const monthQuery = (year: number, month: number) => ({
  queryKey: ['attendance', 'month', year, month] as const,
  queryFn: () => api<AttendanceMonth>(`/api/v1/me/attendance/month?year=${year}&month=${month}`),
  staleTime: 60_000,
});
/** One month of my attendance for the calendar (days after today are not included). */
export const useAttendanceMonth = (year: number, month: number) => useQuery(monthQuery(year, month));

/**
 * Loads, in the background right after sign-in, what the Attendance tab shows first (this month and my corrections), so
 * the tab opens with data instead of a spinner. Cheap: two small requests, skipped while the cached copy is fresh.
 */
export function usePrefetchAttendance(enabled: boolean) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!enabled) return;
    const now = orgDate();
    void qc.prefetchQuery(monthQuery(now.getUTCFullYear(), now.getUTCMonth() + 1));
    void qc.prefetchQuery({ queryKey: ['attendance', 'regularizations'], queryFn: () => api<Regularization[]>('/api/v1/me/attendance/regularizations'), staleTime: 60_000 });
  }, [enabled, qc]);
}

export type PunchBody ={ latitude?: number; longitude?: number; accuracyMeters?: number; selfie?: string };
export const usePunch = () =>
  useAction((b: PunchBody) => api<{ direction: string; at: string; today: Today }>('/api/v1/me/attendance/punch', { method: 'POST', body: b }), [['attendance'], keys.me]); // today + the month calendar

export type LeaveForm = { leaveTypeId: number; fromDate: string; toDate: string; isHalfDay: boolean; halfDaySession?: 'FirstHalf' | 'SecondHalf' | null; reason: string };
export const useApplyLeave = () => useAction((f: LeaveForm) => api<{ id: number }>('/api/v1/me/leave', { method: 'POST', body: f }), [['leave'], keys.me]);
export const useCancelLeave = () => useAction((id: number) => api(`/api/v1/me/leave/${id}/cancel`, { method: 'POST' }), [['leave']]);

/** My attendance corrections (regularizations), newest first. */
export const useMyRegularizations = (enabled = true) =>
  useQuery({ queryKey: ['attendance', 'regularizations'], queryFn: () => api<Regularization[]>('/api/v1/me/attendance/regularizations'), enabled });
export type RegularizationForm = { date: string; status: 'Present' | 'HalfDay'; inTime: string | null; outTime: string | null; reason: string };
export const useRequestRegularization = () =>
  useAction((f: RegularizationForm) => api<{ id: number }>('/api/v1/me/attendance/regularizations', { method: 'POST', body: f }), [['attendance', 'regularizations']]);
export const useCancelRegularization = () =>
  useAction((id: number) => api(`/api/v1/me/attendance/regularizations/${id}/cancel`, { method: 'POST' }), [['attendance', 'regularizations']]);

export const useDecide = () =>
  useAction(
    (v: { kind: 'leave' | 'overtime' | 'regularizations'; id: number; approve: boolean; notes?: string }) =>
      api(`/api/v1/approvals/${v.kind}/${v.id}/${v.approve ? 'approve' : 'reject'}`, { method: 'POST', body: { notes: v.notes ?? null } }),
    [['approvals'], ['hr'], keys.me],
  );

export const useReadNotification = () => useAction((id: number) => api(`/api/v1/me/notifications/${id}/read`, { method: 'POST' }), [keys.notifications, keys.me]);
export const useReadAll = () => useAction(() => api('/api/v1/me/notifications/read-all', { method: 'POST' }), [keys.notifications, keys.me]);
export const useToggleTask = () => useAction((id: number) => api(`/api/v1/me/tasks/${id}/toggle`, { method: 'POST' }), [['tasks']]);
export const useLike = () => useAction((id: number) => api<{ liked: boolean }>(`/api/v1/wall/${id}/like`, { method: 'POST' }), [keys.wall]);
export const usePost = () => useAction((body: string) => api('/api/v1/wall/posts', { method: 'POST', body: { body } }), [keys.wall]);
export const useVote = () => useAction((v: { id: number; optionId: number }) => api(`/api/v1/wall/${v.id}/vote`, { method: 'POST', body: { optionId: v.optionId } }), [keys.wall]);
export const useRevokeSession = () => useAction((id: number) => api(`/api/v1/me/sessions/${id}/revoke`, { method: 'POST' }), [keys.sessions]);
