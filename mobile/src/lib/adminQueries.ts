import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { api } from './api';
import { useAction } from './queries';
import type { Paged } from './types';

/** Response shapes of the phase-4 admin API (src/Codenexify.HRMS.Web/Controllers/Api/AdminPhase4ApiControllers.cs). */
export type CompanyProfile = {
  code: string; name: string; legalName: string | null; email: string; phone: string | null; website: string | null; gstin: string | null; pan: string | null;
  addressLine: string | null; city: string | null; state: string | null; country: string; postalCode: string | null; timeZone: string; industry: string | null;
  brandColor: string; storageUsedMb: number;
};
export type TenantUser = { id: number; fullName: string; email: string; isActive: boolean; isOwner: boolean; roles: string; lastLoginAtUtc: string | null };
export type Subscription =
  | { hasSubscription: false }
  | {
    hasSubscription: true; planName: string; status: 'Trial' | 'Active' | 'PastDue' | 'Paused' | 'Cancelled' | 'Expired'; billingCycle: string; startDate: string; endDate: string;
    trialEndsOn: string | null; graceEndsOn: string | null; autoRenew: boolean; price: number; isTrial: boolean;
    limits: { maxEmployees: number; maxBranches: number; storageLimitGb: number }; userCount: number; features: string[];
  };
export type AuditEntry = {
  id: number; timestampUtc: string; actorName: string | null; actorType: string | null; action: string; entityType: string; entityId: string | null; details: string | null; ipAddress: string | null;
};
export type InvoiceRow = {
  id: number; number: string; purpose: string; invoiceDate: string; dueDate: string; total: number; balance: number;
  status: 'Draft' | 'Issued' | 'PartiallyPaid' | 'Paid' | 'Void' | string; overdue: boolean;
};
export type TicketStatus = 'Open' | 'InProgress' | 'WaitingOnCustomer' | 'Resolved' | 'Closed';
export type TicketRow = {
  id: number; subject: string; category: string; priority: string; status: TicketStatus; raisedByName: string; assignedToName: string | null;
  createdAtUtc: string; lastActivityAtUtc: string; awaitingSupport: boolean;
};
export type TicketDetail = {
  id: number; subject: string; category: string; priority: string; status: TicketStatus; raisedByName: string; assignedToName: string | null;
  createdAtUtc: string; lastActivityAtUtc: string; messages: { id: number; author: string; authorName: string; body: string; createdAtUtc: string }[];
};

const get = <T,>(path: string) => () => api<T>(path);
const post = (path: string, body?: unknown) => api(path, { method: 'POST', body: body ?? {} });
const nextPage = <T,>(last: Paged<T>) => (last.page < last.totalPages ? last.page + 1 : undefined);

export const useCompanyProfile = () => useQuery({ queryKey: ['admin', 'profile'], queryFn: get<CompanyProfile>('/api/v1/admin/profile') });
export const useTenantUsers = (search: string) =>
  useInfiniteQuery({ queryKey: ['admin', 'users', search], initialPageParam: 1, getNextPageParam: nextPage,
    queryFn: ({ pageParam }) => api<Paged<TenantUser>>(`/api/v1/admin/users?page=${pageParam}&search=${encodeURIComponent(search)}`) });
export const useSubscription = () => useQuery({ queryKey: ['admin', 'subscription'], queryFn: get<Subscription>('/api/v1/admin/subscription') });
export const useAudit = () =>
  useInfiniteQuery({ queryKey: ['admin', 'audit'], initialPageParam: 1, getNextPageParam: nextPage,
    queryFn: ({ pageParam }) => api<Paged<AuditEntry>>(`/api/v1/admin/audit?page=${pageParam}`) });
export const useInvoices = () =>
  useInfiniteQuery({ queryKey: ['admin', 'invoices'], initialPageParam: 1, getNextPageParam: nextPage,
    queryFn: ({ pageParam }) => api<Paged<InvoiceRow>>(`/api/v1/admin/billing?page=${pageParam}`) });
export const useTickets = (openOnly: boolean) =>
  useInfiniteQuery({ queryKey: ['admin', 'tickets', openOnly], initialPageParam: 1, getNextPageParam: nextPage,
    queryFn: ({ pageParam }) => api<Paged<TicketRow>>(`/api/v1/admin/support?openOnly=${openOnly}&page=${pageParam}`) });
export const useTicket = (id: number) => useQuery({ queryKey: ['admin', 'ticket', id], queryFn: get<TicketDetail>(`/api/v1/admin/support/${id}`) });

const admin = [['admin']];
export const useRaiseTicket = () =>
  useAction((v: { subject: string; category: string; priority: string; body: string }) => api<{ id: number }>('/api/v1/admin/support', { method: 'POST', body: v }), admin);
export const useReplyTicket = () => useAction((v: { id: number; body: string }) => post(`/api/v1/admin/support/${v.id}/reply`, v), admin);
export const useCloseTicket = () => useAction((id: number) => post(`/api/v1/admin/support/${id}/close`), admin);
export const useReopenTicket = () => useAction((id: number) => post(`/api/v1/admin/support/${id}/reopen`), admin);
