/** IST helpers. India has no DST, so Asia/Kolkata is a fixed UTC+05:30 (Rule 10: store UTC, show IST). */
const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** UTC instant of 00:00 IST on the IST calendar day containing `date`, shifted back `daysBack` days. */
export function startOfIstDay(date: Date = new Date(), daysBack = 0): Date {
  const istMidnight = Math.floor((date.getTime() + IST_OFFSET_MS) / DAY_MS) * DAY_MS;
  return new Date(istMidnight - IST_OFFSET_MS - daysBack * DAY_MS);
}

/** today = since IST midnight; 7d / 30d = since IST midnight 6 / 29 days ago (i.e. 7 / 30 calendar days). */
export function rangeStart(range: 'today' | '7d' | '30d', now: Date = new Date()): Date {
  const daysBack = range === 'today' ? 0 : range === '7d' ? 6 : 29;
  return startOfIstDay(now, daysBack);
}
