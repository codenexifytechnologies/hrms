import { useEffect, useState } from 'react';
import type { Today } from '@/lib/types';
import { orgLocalToEpoch } from '@/lib/orgTime';

/** Ticking "now" (every 30 s by default), so time-based UI moves without a refresh. */
export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

/**
 * Worked seconds today, from the punches (they carry seconds): every In→Out pair plus the running session while clocked
 * in. Days without usable punches (e.g. regularized by HR) fall back to the server's worked minutes.
 */
export function liveSeconds(today: Today | undefined, now: number): number {
  if (!today) return 0;
  let total = 0;
  let openIn: number | null = null;
  for (const p of today.punches) {
    const t = orgLocalToEpoch(p.at); // punches are org-local time; convert with the org's offset, not the phone's
    if (Number.isNaN(t)) continue;
    if (p.direction === 'In') openIn ??= t;
    else if (openIn !== null) { total += Math.max(0, t - openIn); openIn = null; }
  }
  if (openIn !== null && today.isClockedIn) total += Math.max(0, now - openIn);
  const seconds = Math.floor(total / 1000);
  return seconds === 0 && !today.isClockedIn ? today.workedMinutes * 60 : seconds;
}

/** Worked minutes today (same source as liveSeconds). */
export const liveMinutes = (today: Today | undefined, now: number) => Math.floor(liveSeconds(today, now) / 60);
