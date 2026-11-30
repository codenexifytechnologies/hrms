import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { api } from './api';
import type {
  CompensationCycle, CompensationCycleRow, PipDetail, PipInput, PipList, PipObjectiveStatus, PipProgress, PipStatus, ProfileChangeRow, ProfileFields,
  ProfileHome, PromotionDetail, PromotionForm, PromotionInput, PromotionList,
} from './managerTypes';
import { keys as baseKeys, useAction } from './queries';
import type { Paged } from './types';

/** Cache keys for the phase-2 modules. */
export const mk = {
  promotions: ['promotions'] as const,
  promotion: (id: number) => ['promotions', id] as const,
  promotionForm: (employeeId: number | null) => ['promotions', 'form', employeeId] as const,
  pips: ['pips'] as const,
  pip: (id: number) => ['pips', id] as const,
  pipEdit: (id: number) => ['pips', 'edit', id] as const,
  pipForm: ['pips', 'form'] as const,
  compensation: ['compensation'] as const,
  compensationCycle: (id: number) => ['compensation', id] as const,
  profile: ['profile'] as const,
  profileRequests: (status: string) => ['hr', 'profileRequests', status] as const,
};

const get = <T,>(path: string) => () => api<T>(path);
const post = (path: string, body?: unknown) => api(path, { method: 'POST', body: body ?? {} });

// ---------------------------------------------------------------- reads
export const usePromotions = (enabled = true) => useQuery({ queryKey: mk.promotions, queryFn: get<PromotionList>('/api/v1/me/promotions'), enabled });
export const usePromotion = (id: number) => useQuery({ queryKey: mk.promotion(id), queryFn: get<PromotionDetail>(`/api/v1/me/promotions/${id}`) });
export const usePromotionForm = (employeeId: number | null) =>
  useQuery({
    queryKey: mk.promotionForm(employeeId), queryFn: get<PromotionForm>(`/api/v1/me/promotions/form${employeeId ? `?employeeId=${employeeId}` : ''}`),
    placeholderData: (previous) => previous, // keep the form on screen while that person's reviews load
  });
export const usePips = () => useQuery({ queryKey: mk.pips, queryFn: get<PipList>('/api/v1/me/pips') });
export const usePip = (id: number) => useQuery({ queryKey: mk.pip(id), queryFn: get<PipDetail>(`/api/v1/me/pips/${id}`) });
export const usePipForEdit = (id: number, enabled: boolean) =>
  useQuery({ queryKey: mk.pipEdit(id), queryFn: get<PipInput>(`/api/v1/me/pips/${id}/edit`), enabled: enabled && id > 0 });
export const usePipForm = () => useQuery({ queryKey: mk.pipForm, queryFn: get<{ people: { id: number; name: string }[] }>('/api/v1/me/pips/form') });
export const useCompensation = () => useQuery({ queryKey: mk.compensation, queryFn: get<CompensationCycleRow[]>('/api/v1/me/compensation') });
export const useCompensationCycle = (id: number) => useQuery({ queryKey: mk.compensationCycle(id), queryFn: get<CompensationCycle>(`/api/v1/me/compensation/${id}`) });
export const useProfile = () => useQuery({ queryKey: mk.profile, queryFn: get<ProfileHome>('/api/v1/me/profile') });
export const useProfileRequests = (status: string, enabled = true) =>
  useInfiniteQuery({
    queryKey: mk.profileRequests(status), enabled,
    queryFn: ({ pageParam }) => api<Paged<ProfileChangeRow>>(`/api/v1/hr/profile-requests?status=${status}&page=${pageParam}`),
    initialPageParam: 1, getNextPageParam: (last) => (last.page < last.totalPages ? last.page + 1 : undefined),
  });

// ---------------------------------------------------------------- writes
export const useProposePromotion = () => useAction((v: PromotionInput) => api<{ id: number }>('/api/v1/me/promotions', { method: 'POST', body: v }), [mk.promotions]);
export const useDecidePromotion = () => useAction((v: { id: number; approve: boolean; note?: string }) => post(`/api/v1/me/promotions/${v.id}/decide`, v), [['promotions']]);
export const useWithdrawPromotion = () => useAction((id: number) => post(`/api/v1/me/promotions/${id}/withdraw`), [['promotions']]);
export const useApplyPromotion = () => useAction((id: number) => post(`/api/v1/me/promotions/${id}/apply`), [['promotions']]);

export const useCreatePip = () => useAction((v: PipInput) => api<{ id: number }>('/api/v1/me/pips', { method: 'POST', body: v }), [mk.pips]);
export const useSavePipDraft = () => useAction((v: { id: number; plan: PipInput }) => post(`/api/v1/me/pips/${v.id}/edit`, v.plan), [['pips']]);
export const useStartPip = () => useAction((id: number) => post(`/api/v1/me/pips/${id}/start`), [['pips']]);
export const useAcknowledgePip = () => useAction((v: { id: number; text: string }) => post(`/api/v1/me/pips/${v.id}/acknowledge`, v), [['pips']]);
export const usePipCheckIn = () => useAction((v: { id: number; progress: PipProgress; note: string }) => post(`/api/v1/me/pips/${v.id}/check-in`, v), [['pips']]);
export const useSetPipObjective = () => useAction((v: { objectiveId: number; status: PipObjectiveStatus }) => post(`/api/v1/me/pips/objectives/${v.objectiveId}`, v), [['pips']]);
export const useExtendPip = () => useAction((v: { id: number; newEnd: string; reason: string }) => post(`/api/v1/me/pips/${v.id}/extend`, v), [['pips']]);
export const useClosePip = () => useAction((v: { id: number; outcome: PipStatus; note: string }) => post(`/api/v1/me/pips/${v.id}/close`, v), [['pips']]);

export const useSetCompensationLine = () =>
  useAction((v: { lineId: number; percent: number | null; note: string | null }) => post(`/api/v1/me/compensation/lines/${v.lineId}`, v), [['compensation']]);

export const useSubmitProfileChange = () => useAction((v: ProfileFields) => post('/api/v1/me/profile', v), [mk.profile]);
export const useCancelProfileChange = () => useAction((id: number) => post(`/api/v1/me/profile/cancel/${id}`), [mk.profile]);
export const useDecideProfileChange = () =>
  useAction((v: { id: number; approve: boolean; notes: string | null }) => post(`/api/v1/hr/profile-requests/${v.id}/${v.approve ? 'approve' : 'reject'}`, { notes: v.notes }),
    [['hr', 'profileRequests'], baseKeys.me]);
