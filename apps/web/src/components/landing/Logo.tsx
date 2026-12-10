import { cn } from '@/lib/cn';

/** Renza mark (a plate seen from above, cut by a QR corner) + wordmark. */
export function Logo({ className, inverted }: { className?: string; inverted?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden>
        <rect width="32" height="32" rx="9" fill={inverted ? '#fff' : '#0e7490'} />
        <circle
          cx="16"
          cy="16"
          r="9"
          fill="none"
          stroke={inverted ? '#0e7490' : '#fff'}
          strokeWidth="2.5"
        />
        <circle cx="16" cy="16" r="4" fill={inverted ? '#22d3ee' : '#67e8f9'} />
        <rect x="21" y="21" width="6" height="6" rx="1.5" fill={inverted ? '#0e7490' : '#fff'} />
      </svg>
      <span
        className={cn(
          'font-heading text-xl font-extrabold tracking-tight',
          inverted ? 'text-white' : 'text-ink',
        )}
      >
        Renza
      </span>
    </span>
  );
}
