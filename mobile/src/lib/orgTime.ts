/**
 * The organization's wall clock (Asia/Kolkata unless the company chose another zone), independent of the phone's own
 * time zone. The server sends its UTC offset with today's attendance; until then IST (+05:30) is assumed.
 *
 * Times are handled as "shifted" Dates: UTC milliseconds plus the offset, read back with the getUTC* methods. That avoids
 * Intl time-zone support, which differs between Hermes builds.
 */
let offsetMinutes = 330;

export function setOrgOffset(minutes: number | null | undefined) {
  if (typeof minutes === 'number' && Number.isFinite(minutes)) offsetMinutes = minutes;
}

/** Now (or `ms`) as an org-local shifted Date: read it with getUTCHours() etc. */
export const orgDate = (ms: number = Date.now()) => new Date(ms + offsetMinutes * 60_000);

/** Org-local "2026-11-25T09:15:32" (no offset, as the API sends punches) → real epoch milliseconds. */
export function orgLocalToEpoch(iso: string): number {
  const t = Date.parse(`${iso.slice(0, 19)}Z`);
  return Number.isNaN(t) ? NaN : t - offsetMinutes * 60_000;
}

const two = (n: number) => String(n).padStart(2, '0');

/** "20:30:45" for the org's current time (or a given epoch time). */
export function orgClock(ms: number = Date.now()): string {
  const d = orgDate(ms);
  return `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())}`;
}
