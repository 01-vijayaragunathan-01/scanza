import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type FieldProps = {
  /** id of the control; used for the label's htmlFor and the hint/error ids. */
  id: string;
  label?: ReactNode;
  hint?: ReactNode;
  error?: string;
  required?: boolean;
  className?: string;
  children: ReactNode;
};

/** Label + control + hint/error, wired with aria-describedby ids (`${id}-hint`, `${id}-error`). */
export function Field({ id, label, hint, error, required, className, children }: FieldProps) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      {label && (
        <label htmlFor={id} className="text-sm font-medium text-ink">
          {label}
          {required && (
            <span className="ml-0.5 text-danger" aria-hidden>
              *
            </span>
          )}
        </label>
      )}
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-danger" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export const controlBase =
  'w-full rounded-lg border border-line bg-background px-3 text-sm text-ink placeholder:text-muted/70 dark:border-white/15 dark:bg-surface ' +
  'transition-colors focus:border-brand-600 focus:outline-none focus:ring-3 focus:ring-brand-100 dark:focus:ring-brand-900 ' +
  'disabled:cursor-not-allowed disabled:bg-surface disabled:text-muted ' +
  'aria-invalid:border-danger aria-invalid:focus:ring-red-100 dark:aria-invalid:focus:ring-red-500/20';

export function describedBy(id: string, error?: string, hint?: ReactNode) {
  return error ? `${id}-error` : hint ? `${id}-hint` : undefined;
}
