import { useCallback } from 'react';
import { useFeedback } from '@/components/Feedback';

/**
 * Runs an action and reports it: a success toast with `ok`, or the server's explanation as an error toast.
 * Resolves with the result, or undefined when it failed (so callers can stop).
 */
export function useRun() {
  const { toast } = useFeedback();
  return useCallback(async <R,>(action: () => Promise<R>, ok?: string): Promise<R | undefined> => {
    try {
      const r = await action();
      if (ok) toast(ok);
      return r;
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Something went wrong.', 'error');
      return undefined;
    }
  }, [toast]);
}

/** "12,500" / "12500.50" → number, or null when blank or not a number. */
export const parseAmount = (s: string): number | null => {
  const n = Number(s.replace(/[,\s₹]/g, ''));
  return s.trim() === '' || Number.isNaN(n) ? null : n;
};
