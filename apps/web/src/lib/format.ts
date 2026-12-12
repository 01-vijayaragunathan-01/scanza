/**
 * Display formatting. Dates are stored in UTC and always shown in IST (SCANZAA.md Rule 10).
 */
const IST = 'Asia/Kolkata';

const dateTime = new Intl.DateTimeFormat('en-IN', {
  timeZone: IST,
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});
const dateOnly = new Intl.DateTimeFormat('en-IN', {
  timeZone: IST,
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const relative = new Intl.RelativeTimeFormat('en-IN', { numeric: 'auto' });

/** "11 Dec 2026, 3:04 pm" (IST). */
export const formatDateTime = (iso: string | Date) => dateTime.format(new Date(iso));

/** "11 Dec 2026" (IST). */
export const formatDate = (iso: string | Date) => dateOnly.format(new Date(iso));

/** "5 minutes ago", "yesterday"…; falls back to the date after a week. */
export function formatRelative(iso: string | Date, now = Date.now()): string {
  const diff = (new Date(iso).getTime() - now) / 1000;
  const abs = Math.abs(diff);
  if (abs < 45) return 'just now';
  if (abs < 3600) return relative.format(Math.round(diff / 60), 'minute');
  if (abs < 86_400) return relative.format(Math.round(diff / 3600), 'hour');
  if (abs < 7 * 86_400) return relative.format(Math.round(diff / 86_400), 'day');
  return formatDate(iso);
}

/** "1,234" (Indian grouping). */
export const formatNumber = (n: number) => n.toLocaleString('en-IN');

/** "1 admin", "3 admins" (regular English plurals only). */
export const plural = (n: number, word: string, pluralWord = `${word}s`) =>
  `${formatNumber(n)} ${n === 1 ? word : pluralWord}`;

/**
 * A YYYY-MM-DD from an <input type="date"> as the UTC instant of that IST day's start (or end), for API filters.
 */
export function istDayBound(day: string, edge: 'start' | 'end'): string {
  const time = edge === 'start' ? '00:00:00.000' : '23:59:59.999';
  return new Date(`${day}T${time}+05:30`).toISOString();
}

/** Today's IST date as YYYY-MM-DD (for date input max values). */
export const todayIst = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: IST }).format(new Date());

/** "₹180" — prices are stored in paise. */
export function formatPrice(paise: number, currency = 'INR'): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: paise % 100 === 0 ? 0 : 2,
  }).format(paise / 100);
}
