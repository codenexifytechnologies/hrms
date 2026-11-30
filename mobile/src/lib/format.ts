/** Formatting for Indian HR data: ₹ with lakh grouping, readable dates and durations. */

const monthsShort = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthsLong = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Parses "YYYY-MM-DD" (DateOnly) as a local calendar date (no timezone shift). */
export function parseDate(d: string): Date {
  const [y, m, day] = d.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, day);
}

export function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const todayIso = () => toIsoDate(new Date());

export function addDays(iso: string, days: number): string {
  const d = parseDate(iso);
  d.setDate(d.getDate() + days);
  return toIsoDate(d);
}

/** "15 Jun 2026" (or "Mon, 15 Jun" with weekday and without year). */
export function formatDate(iso: string | null | undefined, opts: { weekday?: boolean; year?: boolean } = {}): string {
  if (!iso) return '—';
  const d = parseDate(iso);
  const { weekday = false, year = true } = opts;
  return `${weekday ? `${weekdays[d.getDay()]}, ` : ''}${d.getDate()} ${monthsShort[d.getMonth()]}${year ? ` ${d.getFullYear()}` : ''}`;
}

export function formatRange(from: string, to: string): string {
  if (from === to) return formatDate(from, { weekday: true });
  const a = parseDate(from), b = parseDate(to);
  const sameYear = a.getFullYear() === b.getFullYear();
  return `${formatDate(from, { year: !sameYear })} – ${formatDate(to)}`;
}

/**
 * Clock-in/out and other recorded times, 24-hour with seconds, exactly as the server recorded them in the organization's
 * time zone ("2026-06-15T09:32:07.123" → "09:32:07"). No time-zone conversion happens on the device.
 */
export function formatTime(isoDateTime: string | null | undefined): string {
  if (!isoDateTime) return '—';
  const m = /T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(isoDateTime);
  if (!m) return '—';
  return `${m[1]}:${m[2]}:${m[3] ?? '00'}`;
}

/** Shift start/end "09:30:00" → "09:30" (24-hour, like the clock times). */
export function formatClock(hhmm: string | null | undefined): string {
  return hhmm && /^\d{2}:\d{2}/.test(hhmm) ? hhmm.slice(0, 5) : '—';
}

/** UTC timestamps (notifications, devices) → "2 h ago" / "15 Jun". */
export function timeAgo(isoUtc: string): string {
  const t = Date.parse(isoUtc.endsWith('Z') ? isoUtc : `${isoUtc}Z`);
  if (Number.isNaN(t)) return '';
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} d ago`;
  return formatDate(toIsoDate(new Date(t)), { year: new Date(t).getFullYear() !== new Date().getFullYear() });
}

export function duration(minutes: number): string {
  if (!minutes || minutes <= 0) return '0h 00m';
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
}

/** Seconds as "07:05:09" (HH:mm:ss); spoken form "7 hours 5 minutes 9 seconds" for screen readers. */
export function formatHms(totalSeconds: number, spoken = false): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  if (spoken) return `${h} hours ${m} minutes ${sec} seconds`;
  return [h, m, sec].map((n) => String(n).padStart(2, '0')).join(':');
}

/** ₹ with Indian digit grouping: 1234567 → ₹12,34,567. */
export function money(amount: number, decimals = 0): string {
  const neg = amount < 0;
  const [int, frac] = Math.abs(amount).toFixed(decimals).split('.');
  const last3 = int.slice(-3);
  const rest = int.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${neg ? '−' : ''}₹${rest ? `${rest},${last3}` : last3}${frac ? `.${frac}` : ''}`;
}

export const monthName = (m: number, long = true) => (long ? monthsLong : monthsShort)[m - 1] ?? '';

export function days(n: number): string {
  const v = Number.isInteger(n) ? String(n) : n.toFixed(1);
  return `${v} day${n === 1 ? '' : 's'}`;
}

export function greeting(h: number = new Date().getHours()): string {
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('');
}

/** "14:30" style 24-hour time. */
export const isTime = (t: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t.trim());

export const humanize = (s: string) => s.replace(/([a-z])([A-Z])/g, '$1 $2');

/** Readable plain text from letter HTML: paragraphs, line breaks and list items kept; tags and entities removed. */
export function htmlToText(html: string): string {
  return html
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\s*li[^>]*>/gi, '\n• ')
    .replace(/<\/(p|div|h[1-6]|tr|li|table|ul|ol)\s*>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, '’')
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(Number(n)))
    .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
