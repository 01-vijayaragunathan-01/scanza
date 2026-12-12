'use client';

import { STATS_RANGES, type StatsRange } from '@scanzaa/shared';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';

export const RANGE_LABEL: Record<StatsRange, string> = {
  today: 'Today',
  '7d': '7 days',
  '30d': '30 days',
};

/** Today / 7 days / 30 days (IST calendar days, as the API counts them). */
export function RangePicker({
  value,
  onChange,
  label = 'Date range',
  className,
}: {
  value: StatsRange;
  onChange: (range: StatsRange) => void;
  label?: string;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn('inline-flex rounded-lg border border-line bg-white p-0.5', className)}
    >
      {STATS_RANGES.map((r) => (
        <Button
          key={r}
          size="sm"
          variant={value === r ? 'secondary' : 'ghost'}
          aria-pressed={value === r}
          onClick={() => onChange(r)}
        >
          {RANGE_LABEL[r]}
        </Button>
      ))}
    </div>
  );
}
