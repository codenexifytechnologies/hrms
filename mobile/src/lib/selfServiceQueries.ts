import { useQuery } from '@tanstack/react-query';
import { api } from './api';
import { keys as baseKeys, useAction } from './queries';
import type {
  AnonymousThread, Declaration, ExpenseClaimView, ExpenseHome, FeedbackHub, GoalDetail, GoalForm, GoalList, GoalStatus, Leaderboard, MyAsset, MyBenefit,
  MyOnboardingTask, OneOnOneDetail, OnboardingPlan, ReviewDetail, ReviewRow, SignatureDetail, SignatureRow, SkillProfile, SkillsHome, SurveyRow,
  SurveyToTake, TaxInfo, TravelDetail, TravelMode, TravelRow, ValuesHome, Lookup, OneOnOneRow, Dependent,
} from './selfServiceTypes';

/** Cache keys for the phase-1 self-service modules. */
export const k = {
  leaderboard: ['leaderboard'] as const,
  tax: ['tax'] as const,
  expenses: ['expenses'] as const,
  expense: (id: number, mode: string) => ['expenses', id, mode] as const,
  benefits: ['benefits'] as const,
  reviews: ['reviews'] as const,
  review: (id: number) => ['reviews', id] as const,
  feedbackHub: ['feedbackHub'] as const,
  oneOnOnes: ['oneOnOnes'] as const,
  oneOnOne: (id: number) => ['oneOnOnes', id] as const,
  skills: ['skills'] as const,
  skillPerson: (id: number) => ['skills', 'person', id] as const,
  values: (value: number | null) => ['values', value] as const,
  goals: (tab: string, fy: number | null) => ['goals', tab, fy] as const,
  goal: (id: number) => ['goals', 'one', id] as const,
  goalForm: ['goals', 'form'] as const,
  onboarding: ['onboarding'] as const,
  onboardingPlan: (id: number) => ['onboarding', id] as const,
  sign: ['sign'] as const,
  signOne: (id: number) => ['sign', id] as const,
  travel: ['travel'] as const,
  trip: (id: number) => ['travel', id] as const,
  assets: ['assets'] as const,
  surveys: ['surveys'] as const,
  survey: (id: number) => ['surveys', id] as const,
  feedbackCategories: ['anonFeedback', 'categories'] as const,
};

const get = <T,>(path: string) => () => api<T>(path);
const post = (path: string, body?: unknown) => api(path, { method: 'POST', body: body ?? {} });

// ---------------------------------------------------------------- reads
export const useLeaderboard = () => useQuery({ queryKey: k.leaderboard, queryFn: get<Leaderboard>('/api/v1/me/leaderboard'), staleTime: 5 * 60_000 });
export const useTax = () => useQuery({ queryKey: k.tax, queryFn: get<TaxInfo>('/api/v1/me/tax') });
export const useExpenses = (enabled = true) => useQuery({ queryKey: k.expenses, queryFn: get<ExpenseHome>('/api/v1/me/expenses'), enabled });
export const useExpense = (id: number, mode: 'mine' | 'review') =>
  useQuery({ queryKey: k.expense(id, mode), queryFn: get<ExpenseClaimView>(mode === 'review' ? `/api/v1/me/expenses/review/${id}` : `/api/v1/me/expenses/${id}`) });
export const useBenefits = () => useQuery({ queryKey: k.benefits, queryFn: get<MyBenefit[]>('/api/v1/me/benefits') });
export const useReviews = () => useQuery({ queryKey: k.reviews, queryFn: get<{ mine: ReviewRow[]; toWrite: ReviewRow[] }>('/api/v1/me/reviews') });
export const useReview = (id: number) => useQuery({ queryKey: k.review(id), queryFn: get<ReviewDetail>(`/api/v1/me/reviews/${id}`) });
export const useFeedbackHub = () => useQuery({ queryKey: k.feedbackHub, queryFn: get<FeedbackHub>('/api/v1/me/feedback-hub') });
export const useOneOnOnes = () => useQuery({ queryKey: k.oneOnOnes, queryFn: get<{ me: number; meetings: OneOnOneRow[]; partners: Lookup[] }>('/api/v1/me/one-on-ones') });
export const useOneOnOne = (id: number) => useQuery({ queryKey: k.oneOnOne(id), queryFn: get<OneOnOneDetail>(`/api/v1/me/one-on-ones/${id}`) });
export const useSkills = () => useQuery({ queryKey: k.skills, queryFn: get<SkillsHome>('/api/v1/me/skills') });
export const useSkillPerson = (id: number) => useQuery({ queryKey: k.skillPerson(id), queryFn: get<SkillProfile>(`/api/v1/me/skills/people/${id}`) });
export const useValues = (value: number | null) =>
  useQuery({ queryKey: k.values(value), queryFn: get<ValuesHome>(`/api/v1/me/values${value ? `?value=${value}` : ''}`) });
export const useGoals = (tab: string, fy: number | null) =>
  useQuery({ queryKey: k.goals(tab, fy), queryFn: get<GoalList>(`/api/v1/me/goals?tab=${tab}${fy ? `&fy=${fy}` : ''}`) });
export const useGoal = (id: number, enabled = true) => useQuery({ queryKey: k.goal(id), queryFn: get<GoalDetail>(`/api/v1/me/goals/${id}`), enabled: enabled && id > 0 });
export const useGoalForm = () => useQuery({ queryKey: k.goalForm, queryFn: get<GoalForm>('/api/v1/me/goals/form'), staleTime: 10 * 60_000 });
export const useOnboarding = () => useQuery({ queryKey: k.onboarding, queryFn: get<MyOnboardingTask[]>('/api/v1/me/onboarding') });
export const useOnboardingPlan = (id: number) => useQuery({ queryKey: k.onboardingPlan(id), queryFn: get<OnboardingPlan>(`/api/v1/me/onboarding/${id}`) });
export const useSignatures = () => useQuery({ queryKey: k.sign, queryFn: get<SignatureRow[]>('/api/v1/me/sign') });
export const useSignature = (id: number) => useQuery({ queryKey: k.signOne(id), queryFn: get<SignatureDetail>(`/api/v1/me/sign/${id}`) });
export const useTravel = (enabled = true) => useQuery({ queryKey: k.travel, queryFn: get<{ mine: TravelRow[]; toApprove: TravelRow[] }>('/api/v1/me/travel'), enabled });
export const useTrip = (id: number) => useQuery({ queryKey: k.trip(id), queryFn: get<TravelDetail>(`/api/v1/me/travel/${id}`) });
export const useAssets = () => useQuery({ queryKey: k.assets, queryFn: get<MyAsset[]>('/api/v1/me/assets') });
export const useSurveys = () => useQuery({ queryKey: k.surveys, queryFn: get<SurveyRow[]>('/api/v1/me/surveys') });
export const useSurvey = (id: number) => useQuery({ queryKey: k.survey(id), queryFn: get<SurveyToTake>(`/api/v1/me/surveys/${id}`) });
export const useFeedbackCategories = () =>
  useQuery({ queryKey: k.feedbackCategories, queryFn: get<string[]>('/api/v1/me/feedback/categories'), staleTime: 60 * 60_000 });

// ---------------------------------------------------------------- writes (each refreshes what it changes)
export const useSaveTax = () => useAction((d: Declaration & { submit: boolean }) => post('/api/v1/me/tax', d), [k.tax]);

export const useSubmitExpense = () => useAction((form: FormData) => api<{ id: number }>('/api/v1/me/expenses', { method: 'POST', body: form }), [k.expenses, baseKeys.me]);
export const useCancelExpense = () => useAction((id: number) => post(`/api/v1/me/expenses/${id}/cancel`), [k.expenses]);
export const useDecideExpense = () =>
  useAction((v: { id: number; approve: boolean; notes?: string }) => post(`/api/v1/me/expenses/review/${v.id}`, { approve: v.approve, notes: v.notes ?? null }), [k.expenses, baseKeys.me]);

export const useJoinBenefit = () => useAction((v: { planId: number; dependents: Dependent[] }) => post(`/api/v1/me/benefits/${v.planId}/join`, v.dependents), [k.benefits]);
export const useLeaveBenefit = () => useAction((planId: number) => post(`/api/v1/me/benefits/${planId}/leave`), [k.benefits]);
export const useSaveDependents = () =>
  useAction((v: { enrollmentId: number; dependents: Dependent[] }) => post(`/api/v1/me/benefits/enrollments/${v.enrollmentId}/dependents`, v.dependents), [k.benefits]);

export type AnswerInput = { questionId: number; rating: number | null; text: string | null };
export const useSaveSelfReview = () =>
  useAction((v: { id: number; answers: AnswerInput[]; submit: boolean }) => post(`/api/v1/me/reviews/${v.id}/self`, v), [k.reviews, ['reviews']]);
export const useSaveManagerReview = () =>
  useAction((v: { id: number; answers: AnswerInput[]; overallRating: number | null; submit: boolean }) => post(`/api/v1/me/reviews/${v.id}/manager`, v), [['reviews']]);
export const useAcknowledgeReview = () => useAction((v: { id: number; comment: string }) => post(`/api/v1/me/reviews/${v.id}/acknowledge`, v), [['reviews']]);

export type FeedbackVisibility = 'Private' | 'PersonAndManagers' | 'ManagersOnly';
export const useGiveFeedback = () =>
  useAction((v: { aboutEmployeeId: number; tone: 'Appreciation' | 'Suggestion'; visibility: FeedbackVisibility; body: string; requestId?: number | null }) =>
    post('/api/v1/me/feedback-hub/give', v), [k.feedbackHub]);
export const useRequestFeedback = () =>
  useAction((v: { aboutEmployeeId: number; recipientIds: number[]; question: string; dueOn: string | null }) => post('/api/v1/me/feedback-hub/request', v), [k.feedbackHub]);
export const useDeclineFeedback = () => useAction((rowId: number) => post(`/api/v1/me/feedback-hub/requests/${rowId}/decline`), [k.feedbackHub]);

export const useScheduleOneOnOne = () =>
  useAction((v: { otherEmployeeId: number; onDate: string; startsAt: string; durationMinutes: number; repeat: string; firstTopic: string | null }) =>
    api<{ id: number }>('/api/v1/me/one-on-ones', { method: 'POST', body: v }), [k.oneOnOnes]);
const meeting = [['oneOnOnes']];
export const useSaveMeetingNotes = () => useAction((v: { id: number; shared: string; mine: string }) => post(`/api/v1/me/one-on-ones/${v.id}/notes`, v), meeting);
export const useAddMeetingItem = () =>
  useAction((v: { id: number; kind: 'Agenda' | 'Action'; text: string; ownerId: number | null; dueOn: string | null }) => post(`/api/v1/me/one-on-ones/${v.id}/items`, v), meeting);
export const useToggleMeetingItem = () => useAction((itemId: number) => post(`/api/v1/me/one-on-ones/items/${itemId}/toggle`), meeting);
export const useRemoveMeetingItem = () => useAction((itemId: number) => post(`/api/v1/me/one-on-ones/items/${itemId}/remove`), meeting);
export const useRescheduleMeeting = () => useAction((v: { id: number; onDate: string; startsAt: string }) => post(`/api/v1/me/one-on-ones/${v.id}/reschedule`, v), meeting);
export const useCancelMeeting = () => useAction((id: number) => post(`/api/v1/me/one-on-ones/${id}/cancel`), meeting);
export const useCompleteMeeting = () => useAction((id: number) => api<{ nextId: number | null }>(`/api/v1/me/one-on-ones/${id}/complete`, { method: 'POST', body: {} }), meeting);

export const useSetSkillLevel = () => useAction((v: { skillId: number; level: number }) => post('/api/v1/me/skills', v), [['skills']]);
export const useAssessSkill = () =>
  useAction((v: { employeeId: number; skillId: number; level: number; note?: string | null }) => post(`/api/v1/me/skills/people/${v.employeeId}`, v), [['skills']]);

export const useShoutout = () => useAction((v: { toEmployeeId: number; coreValueId: number; message: string }) => post('/api/v1/me/values', v), [['values']]);
export const useRemoveShoutout = () => useAction((id: number) => post(`/api/v1/me/values/${id}/remove`), [['values']]);

export type GoalInput = {
  title: string; description: string | null; level: 'Company' | 'Department' | 'Individual'; departmentId: number | null; ownerEmployeeId: number | null;
  parentGoalId: number | null; startsOn: string; dueOn: string;
};
export const useSaveGoal = () =>
  useAction((v: { id: number | null; goal: GoalInput }) => api<{ id: number }>(v.id ? `/api/v1/me/goals/${v.id}` : '/api/v1/me/goals', { method: 'POST', body: v.goal }), [['goals']]);
export const useDeleteGoal = () => useAction((id: number) => post(`/api/v1/me/goals/${id}/delete`), [['goals']]);
export const useAddKeyResult = () =>
  useAction((v: { goalId: number; title: string; type: string; startValue: number; targetValue: number; unit: string | null }) => post(`/api/v1/me/goals/${v.goalId}/key-results`, v), [['goals']]);
export const useRemoveKeyResult = () => useAction((krId: number) => post(`/api/v1/me/goals/key-results/${krId}/remove`), [['goals']]);
export const useGoalCheckIn = () =>
  useAction((v: { goalId: number; values: Record<number, number>; status: GoalStatus; progress: number | null; note: string | null }) =>
    post(`/api/v1/me/goals/${v.goalId}/check-in`, v), [['goals']]);

export const useCompleteOnboardingTask = () => useAction((v: { taskId: number; note: string | null }) => post(`/api/v1/me/onboarding/tasks/${v.taskId}/complete`, v), [['onboarding']]);

export const useSendSignCode = () => useAction((id: number) => post(`/api/v1/me/sign/${id}/code`), [['sign']]);
export const useSignLetter = () => useAction((v: { id: number; code: string; typedName: string; agree: boolean }) => post(`/api/v1/me/sign/${v.id}`, v), [['sign'], baseKeys.me]);
export const useDeclineLetter = () => useAction((v: { id: number; reason: string }) => post(`/api/v1/me/sign/${v.id}/decline`, v), [['sign']]);

export type TravelInput = {
  purpose: string; fromCity: string; toCity: string; departOn: string; returnOn: string | null; mode: TravelMode; needsAccommodation: boolean;
  estimatedCost: number | null; advanceRequested: number | null; notes: string | null;
};
export const useSubmitTravel = () => useAction((t: TravelInput) => api<{ id: number }>('/api/v1/me/travel', { method: 'POST', body: t }), [k.travel]);
export const useCancelTravel = () => useAction((id: number) => post(`/api/v1/me/travel/${id}/cancel`), [['travel']]);
export const useDecideTravel = () => useAction((v: { id: number; approve: boolean; note?: string }) => post(`/api/v1/me/travel/${v.id}/decide`, v), [['travel'], baseKeys.me]);

export const useAcknowledgeAsset = () => useAction((id: number) => post(`/api/v1/me/assets/${id}/acknowledge`), [k.assets]);
export const useSubmitSurvey = () => useAction((v: { id: number; answers: Record<number, string | null> }) => post(`/api/v1/me/surveys/${v.id}`, v.answers), [k.surveys]);

export const useSendAnonymousFeedback = () =>
  useAction((v: { category: string; subject: string; body: string }) => api<{ code: string }>('/api/v1/me/feedback', { method: 'POST', body: v }), []);
export const useOpenAnonymousFeedback = () =>
  useAction((v: { code: string; reply?: string | null }) => api<AnonymousThread>('/api/v1/me/feedback/open', { method: 'POST', body: v }), []);
