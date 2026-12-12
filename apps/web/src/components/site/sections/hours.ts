import { WEEK_DAYS, type OpeningDay } from '@scanzaa/shared';

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

/** Monday = 0 and minutes since midnight, in India time (restaurants are in IST whatever the guest's clock). */
export function istNow(date = new Date()): { day: number; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  const day = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(get('weekday'));
  return { day: Math.max(day, 0), minutes: Number(get('hour')) * 60 + Number(get('minute')) };
}

/** 23:30 → "11:30 pm". */
export function formatTime(hhmm: string): string {
  const total = toMin(hhmm);
  const h = Math.floor(total / 60);
  const m = total % 60;
  const suffix = h < 12 ? 'am' : 'pm';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${suffix}`;
}

export const formatDay = (d: OpeningDay) =>
  d.closed ? 'Closed' : `${formatTime(d.open)} – ${formatTime(d.close)}`;

/** Open right now? A day whose close is before its open runs past midnight. */
export function openStatus(hours: OpeningDay[], now = istNow()): { open: boolean; label: string } {
  const today = hours[now.day];
  const yesterday = hours[(now.day + 6) % 7];
  if (yesterday && !yesterday.closed && toMin(yesterday.close) < toMin(yesterday.open)) {
    if (now.minutes < toMin(yesterday.close)) {
      return { open: true, label: `Open now · until ${formatTime(yesterday.close)}` };
    }
  }
  if (today && !today.closed) {
    const o = toMin(today.open);
    const c = toMin(today.close);
    const overnight = c < o;
    if (now.minutes >= o && (overnight || now.minutes < c)) {
      return { open: true, label: `Open now · until ${formatTime(today.close)}` };
    }
    if (now.minutes < o)
      return { open: false, label: `Closed now · opens ${formatTime(today.open)}` };
  }
  for (let i = 1; i <= 7; i++) {
    const d = hours[(now.day + i) % 7];
    if (d && !d.closed) {
      const when = i === 1 ? 'tomorrow' : WEEK_DAYS[(now.day + i) % 7];
      return { open: false, label: `Closed now · opens ${when} at ${formatTime(d.open)}` };
    }
  }
  return { open: false, label: 'Closed' };
}
