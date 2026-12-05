import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { QueryClient, type Query } from '@tanstack/react-query';
import type { PersistQueryClientOptions } from '@tanstack/react-query-persist-client';
import { ApiError } from './api';

const DAY = 24 * 60 * 60_000;

/**
 * One query client for the app. Data stays in memory for a day (so it can be saved to the device), is considered fresh
 * for 20 s, and failed requests are retried once, except errors a retry can't fix (permissions, missing module,
 * expired session, validation).
 */
export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 20_000,
        gcTime: DAY,
        // 429 (too many requests) is not retried either: retrying only adds to the load that caused it.
        retry: (count, error) => !(error instanceof ApiError && [400, 401, 402, 403, 404, 409, 422, 429].includes(error.status)) && count < 1,
      },
    },
  });
}

/**
 * What is kept on the device between launches, so screens open instantly with what was there last time and refresh in
 * place (no loading placeholders on a slow network). Everyday lists only. Never pay or money detail (payslips, tax,
 * compensation, payroll), the directory, notifications, the social wall, device sessions, anonymous feedback, selfies or
 * employee records; and not today's attendance, which must never show yesterday's clock-in state, even briefly (the
 * calendar's today cell is always drawn from today's live figure).
 */
const KEEP = new Set(['me', 'leave', 'approvals', 'holidays', 'celebrations', 'tasks', 'expenses', 'travel', 'assets', 'surveys',
  'goals', 'reviews', 'onboarding', 'sign', 'leaderboard', 'values', 'skills', 'oneOnOnes', 'feedbackHub', 'promotions', 'pips']);
const KEEP_HR = new Set(['dashboard', 'lookups', 'orgChart', 'leave', 'expenses', 'travel', 'onboarding', 'exits', 'surveys', 'profileRequests']);

function keep(q: Query): boolean {
  if (q.state.status !== 'success') return false;
  const [a, b] = q.queryKey as unknown[];
  return KEEP.has(a as string)
    || (a === 'hr' && KEEP_HR.has(b as string))
    || (a === 'attendance' && (b === 'month' || b === 'regularizations'));
}

export const persister = createAsyncStoragePersister({ storage: AsyncStorage, key: 'cnx.queryCache', throttleTime: 1500 });

export const persistOptions: Omit<PersistQueryClientOptions, 'queryClient'> = {
  persister,
  maxAge: DAY,
  // Bump when cached shapes change so old data is dropped instead of misread.
  buster: 'v1',
  dehydrateOptions: { shouldDehydrateQuery: keep },
};

/** Removes everything saved on the device (sign-out). */
export const clearSavedCache = () => persister.removeClient();
