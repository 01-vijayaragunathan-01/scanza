'use client';

import { useEffect, useState } from 'react';
import { WEEK_DAYS, type OpeningDay } from '@scanzaa/shared';
import { cn } from '@/lib/cn';
import { formatDay, istNow, openStatus } from './hours';

/**
 * Hours table with today highlighted and an "Open now" badge. Time-dependent bits render after mount, so the
 * server HTML (cached) never disagrees with the guest's clock.
 */
export function OpeningHours({ hours, compact }: { hours: OpeningDay[]; compact?: boolean }) {
  const [now, setNow] = useState<ReturnType<typeof istNow> | null>(null);
  useEffect(() => {
    setNow(istNow());
    const t = setInterval(() => setNow(istNow()), 60_000);
    return () => clearInterval(t);
  }, []);
  const status = now ? openStatus(hours, now) : null;

  return (
    <div>
      {status && !compact && (
        <p
          className={cn(
            'mb-3 inline-flex items-center gap-2 rounded-full bg-(--t-primary-soft) px-3 py-1 text-sm font-semibold text-(--t-primary-soft-text)',
          )}
        >
          {/* Fixed green/grey dot, like the veg mark: a status colour guests already know. */}
          <span
            aria-hidden
            className={cn('size-2 rounded-full', status.open ? 'bg-green-600' : 'bg-zinc-400')}
          />
          {status.label}
        </p>
      )}
      <dl
        className={cn('grid grid-cols-[auto_1fr] gap-x-6', compact ? 'gap-y-1 text-sm' : 'gap-y-2')}
      >
        {WEEK_DAYS.map((day, i) => {
          const d = hours[i];
          if (!d) return null;
          const today = now?.day === i;
          return (
            <div key={day} className={cn('contents', today && 'font-semibold')}>
              <dt>
                {compact ? day.slice(0, 3) : day}
                {today && <span className="sr-only"> (today)</span>}
              </dt>
              <dd className={cn('text-right tabular-nums', d.closed && 'text-(--t-muted)')}>
                {formatDay(d)}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}
