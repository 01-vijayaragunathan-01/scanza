import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** The white card used by the (auth) pages. */
export function AuthCard({
  title,
  description,
  children,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      aria-labelledby="auth-card-title"
      className={cn(
        'rounded-2xl border border-brand-100 bg-white p-6 shadow-pop sm:p-8',
        className,
      )}
    >
      <h1 id="auth-card-title" className="font-heading text-2xl font-bold tracking-tight text-ink">
        {title}
      </h1>
      {description && <p className="mt-1.5 text-sm text-muted">{description}</p>}
      <div className="mt-6">{children}</div>
    </section>
  );
}
