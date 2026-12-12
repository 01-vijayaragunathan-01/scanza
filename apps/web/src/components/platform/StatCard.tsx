import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Skeleton } from '@/components/ui/Skeleton';
import { formatNumber } from '@/lib/format';

/** Number tile for the overview. `value` null/undefined renders a skeleton. */
export function StatCard({
  label,
  value,
  icon: Icon,
  href,
  children,
}: {
  label: string;
  value: number | null | undefined;
  icon: LucideIcon;
  href?: string;
  children?: ReactNode;
}) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-muted">{label}</p>
        <span className="grid size-9 place-items-center rounded-lg bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
          <Icon className="size-5" aria-hidden />
        </span>
      </div>
      {value == null ? (
        <Skeleton className="mt-2 h-9 w-20" />
      ) : (
        <p className="mt-1 font-heading text-3xl font-bold tabular-nums text-ink">
          {formatNumber(value)}
        </p>
      )}
      {children && <div className="mt-3 text-sm text-muted">{children}</div>}
    </>
  );
  const cls = 'block rounded-2xl border border-line bg-card p-5 shadow-card';
  return href ? (
    <Link
      href={href}
      className={`${cls} transition-colors hover:border-brand-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 dark:hover:border-brand-500/40`}
    >
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}
