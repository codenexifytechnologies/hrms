import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { api } from './api';
import type {
  Analytics, AssetCondition, AssetDetail, AssetRow, AssetStatus, ExitDetail, ExitRow, FeedbackThread, FeedbackThreadRow, HrExpenseClaim, HrTrip, OnboardingCandidate,
  OnboardingPlanRow, OrgNode, PayrollLine, PayrollRunRow, SelfieDay, SurveyResults,
} from './hrTypes';
import { useAction } from './queries';
import type { ExpenseClaimRow, OnboardingPlan, SurveyRow, TravelRow } from './selfServiceTypes';
import type { Paged } from './types';

/** Cache keys for the phase-3 HR modules (all under 'hr' so HR refreshes and sign-out treat them together). */
export const hk = {
  expenses: (tab: string) => ['hr', 'expenses', tab] as const,
  expense: (id: number) => ['hr', 'expense', id] as const,
  travel: (status: string) => ['hr', 'travel', status] as const,
  trip: (id: number) => ['hr', 'trip', id] as const,
  selfies: (date: string | null) => ['hr', 'selfies', date] as const,
  feedback: (all: boolean) => ['hr', 'feedback', all] as const,
  thread: (id: number) => ['hr', 'thread', id] as const,
  surveys: ['hr', 'surveys'] as const,
  survey: (id: number) => ['hr', 'survey', id] as const,
  assets: (search: string, status: string) => ['hr', 'assets', search, status] as const,
  asset: (id: number) => ['hr', 'asset', id] as const,
  onboarding: (all: boolean) => ['hr', 'onboarding', all] as const,
  onboardingPlan: (id: number) => ['hr', 'onboardingPlan', id] as const,
  exits: (status: string) => ['hr', 'exits', status] as const,
  exit: (id: number) => ['hr', 'exit', id] as const,
  payroll: ['hr', 'payroll'] as const,
  payrollRun: (id: number) => ['hr', 'payrollRun', id] as const,
  orgChart: ['hr', 'orgChart'] as const,
  analytics: ['hr', 'analytics'] as const,
};

const get = <T,>(path: string) => () => api<T>(path);
const post = (path: string, body?: unknown) => api(path, { method: 'POST', body: body ?? {} });
const nextPage = <T,>(last: Paged<T>) => (last.page < last.totalPages ? last.page + 1 : undefined);
const hr = [['hr']];

// ---------------------------------------------------------------- reads
export const useHrExpenses = (tab: string) =>
  useInfiniteQuery({ queryKey: hk.expenses(tab), queryFn: ({ pageParam }) => api<Paged<ExpenseClaimRow>>(`/api/v1/hr/expenses?tab=${tab}&page=${pageParam}`), initialPageParam: 1, getNextPageParam: nextPage });
export const useHrExpense = (id: number) => useQuery({ queryKey: hk.expense(id), queryFn: get<HrExpenseClaim>(`/api/v1/hr/expenses/${id}`) });
export const useHrTravel = (status: string) => useQuery({ queryKey: hk.travel(status), queryFn: get<TravelRow[]>(`/api/v1/hr/travel${status ? `?status=${status}` : ''}`) });
export const useHrTrip = (id: number) => useQuery({ queryKey: hk.trip(id), queryFn: get<HrTrip>(`/api/v1/hr/travel/${id}`) });
export const useSelfies = (date: string | null) => useQuery({ queryKey: hk.selfies(date), queryFn: get<SelfieDay>(`/api/v1/hr/selfies${date ? `?date=${date}` : ''}`) });
export const useFeedbackInbox = (all: boolean) => useQuery({ queryKey: hk.feedback(all), queryFn: get<FeedbackThreadRow[]>(`/api/v1/hr/feedback?all=${all}`) });
export const useFeedbackThread = (id: number) => useQuery({ queryKey: hk.thread(id), queryFn: get<FeedbackThread>(`/api/v1/hr/feedback/${id}`) });
export const useHrSurveys = () => useQuery({ queryKey: hk.surveys, queryFn: get<SurveyRow[]>('/api/v1/hr/surveys') });
export const useSurveyResults = (id: number) => useQuery({ queryKey: hk.survey(id), queryFn: get<SurveyResults>(`/api/v1/hr/surveys/${id}`) });
export const useHrAssets = (search: string, status: string) =>
  useInfiniteQuery({
    queryKey: hk.assets(search, status), initialPageParam: 1, getNextPageParam: (last: { page: Paged<AssetRow> }) => nextPage(last.page),
    queryFn: ({ pageParam }) => api<{ categories: string[]; page: Paged<AssetRow> }>(`/api/v1/hr/assets?page=${pageParam}&search=${encodeURIComponent(search)}${status ? `&status=${status}` : ''}`),
  });
export const useHrAsset = (id: number) => useQuery({ queryKey: hk.asset(id), queryFn: get<AssetDetail>(`/api/v1/hr/assets/${id}`) });
export const useHrOnboarding = (all: boolean) => useQuery({ queryKey: hk.onboarding(all), queryFn: get<{ plans: OnboardingPlanRow[]; candidates: OnboardingCandidate[] }>(`/api/v1/hr/onboarding?all=${all}`) });
export const useHrOnboardingPlan = (id: number) => useQuery({ queryKey: hk.onboardingPlan(id), queryFn: get<OnboardingPlan>(`/api/v1/hr/onboarding/${id}`) });
export const useExits = (status: string) =>
  useInfiniteQuery({ queryKey: hk.exits(status), queryFn: ({ pageParam }) => api<Paged<ExitRow>>(`/api/v1/hr/exits?page=${pageParam}${status ? `&status=${status}` : ''}`), initialPageParam: 1, getNextPageParam: nextPage });
export const useExit = (id: number) => useQuery({ queryKey: hk.exit(id), queryFn: get<ExitDetail>(`/api/v1/hr/exits/${id}`) });
export const usePayrollRuns = () => useQuery({ queryKey: hk.payroll, queryFn: get<PayrollRunRow[]>('/api/v1/hr/payroll') });
export const usePayrollRun = (id: number) => useQuery({ queryKey: hk.payrollRun(id), queryFn: get<{ run: PayrollRunRow; lines: PayrollLine[] }>(`/api/v1/hr/payroll/${id}`) });
export const useOrgChart = () => useQuery({ queryKey: hk.orgChart, queryFn: get<OrgNode[]>('/api/v1/hr/org-chart'), staleTime: 10 * 60_000 });
export const useAnalytics = () => useQuery({ queryKey: hk.analytics, queryFn: get<Analytics>('/api/v1/hr/analytics'), staleTime: 10 * 60_000 });

// ---------------------------------------------------------------- writes
export const useFinanceApprove = () => useAction((v: { id: number; payout: 'Payroll' | 'Direct'; notes?: string | null }) => post(`/api/v1/hr/expenses/${v.id}/approve`, v), hr);
export const useFinanceReject = () => useAction((v: { id: number; notes: string }) => post(`/api/v1/hr/expenses/${v.id}/reject`, v), hr);
export const useMarkExpensePaid = () => useAction((v: { id: number; paidOn: string; reference: string }) => post(`/api/v1/hr/expenses/${v.id}/paid`, v), hr);

export const useDeskDecide = () => useAction((v: { id: number; approve: boolean; note?: string }) => post(`/api/v1/hr/travel/${v.id}/decide`, v), [['hr'], ['travel']]);
export const useDeskBook = () => useAction((v: { id: number; details: string; bookedCost: number | null }) => post(`/api/v1/hr/travel/${v.id}/book`, v), [['hr'], ['travel']]);
export const useDeskAdvance = () => useAction((v: { id: number; amount: number; paidOn: string }) => post(`/api/v1/hr/travel/${v.id}/advance`, v), [['hr'], ['travel']]);
export const useDeskComplete = () => useAction((id: number) => post(`/api/v1/hr/travel/${id}/complete`), [['hr'], ['travel']]);

export const useReplyFeedback = () => useAction((v: { id: number; body: string; close: boolean }) => post(`/api/v1/hr/feedback/${v.id}`, v), hr);
export const useCloseSurvey = () => useAction((id: number) => post(`/api/v1/hr/surveys/${id}/close`), [['hr'], ['surveys']]);

export const useAssignAsset = () => useAction((v: { id: number; employeeId: number; expectedReturn: string | null; notes: string | null }) => post(`/api/v1/hr/assets/${v.id}/assign`, v), hr);
export const useReturnAsset = () => useAction((v: { id: number; condition: AssetCondition; notes: string | null }) => post(`/api/v1/hr/assets/${v.id}/return`, v), hr);
export const useAssetStatus = () => useAction((v: { id: number; status: AssetStatus }) => post(`/api/v1/hr/assets/${v.id}/status`, v), hr);

export const useHrCompleteTask = () => useAction((v: { taskId: number; note: string | null }) => post(`/api/v1/hr/onboarding/tasks/${v.taskId}/complete`, v), [['hr'], ['onboarding']]);
export const useHrReopenTask = () => useAction((taskId: number) => post(`/api/v1/hr/onboarding/tasks/${taskId}/reopen`), [['hr'], ['onboarding']]);

export const useApproveExit = () => useAction((v: { id: number; lastWorkingDay: string; notes: string | null }) => post(`/api/v1/hr/exits/${v.id}/approve`, v), hr);
export const useRejectExit = () => useAction((v: { id: number; notes: string }) => post(`/api/v1/hr/exits/${v.id}/reject`, v), hr);
export const useExitChecklist = () => useAction((v: { id: number; itemId: number; completed: boolean }) => post(`/api/v1/hr/exits/${v.id}/checklist`, v), hr);
export const useExitInterview = () => useAction((v: { id: number; notes: string }) => post(`/api/v1/hr/exits/${v.id}/interview`, v), hr);
export const useCompleteExit = () => useAction((id: number) => post(`/api/v1/hr/exits/${id}/complete`), hr);
