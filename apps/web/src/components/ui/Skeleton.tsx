import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

/** Grey pulsing placeholder; pulse stops under prefers-reduced-motion. Decorative (aria-hidden). */
export function Skeleton({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden
      className={cn(
        'animate-pulse rounded-md bg-slate-200/80 motion-reduce:animate-none',
        className,
      )}
      {...rest}
    />
  );
}

/** A few text-line skeletons. */
export function SkeletonText({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div className={cn('flex flex-col gap-2', className)} aria-hidden>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} className={cn('h-3.5', i === lines - 1 ? 'w-2/3' : 'w-full')} />
      ))}
    </div>
  );
}
