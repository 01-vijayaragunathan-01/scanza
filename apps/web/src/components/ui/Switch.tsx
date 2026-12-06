'use client';

import { useId, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type SwitchProps = {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label?: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
  id?: string;
  className?: string;
  size?: 'sm' | 'md';
};

/** On/off toggle (role="switch"; Space/Enter toggle it as a native button). */
export function Switch({
  checked,
  onCheckedChange,
  label,
  description,
  disabled,
  id,
  className,
  size = 'md',
}: SwitchProps) {
  const autoId = useId();
  const switchId = id ?? autoId;
  const sm = size === 'sm';
  return (
    <div className={cn('flex items-start gap-3', className)}>
      {/* A switch is a form control, not an action button, so it is exempt from <Button>. */}
      <button
        id={switchId}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={description ? `${switchId}-desc` : undefined}
        disabled={disabled}
        onClick={() => onCheckedChange(!checked)}
        className={cn(
          'relative inline-flex shrink-0 cursor-pointer items-center rounded-full transition-colors',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600',
          'disabled:cursor-not-allowed disabled:opacity-50',
          sm ? 'h-5 w-9' : 'h-6 w-11',
          checked ? 'bg-brand-700' : 'bg-slate-300',
        )}
      >
        <span
          aria-hidden
          className={cn(
            'inline-block rounded-full bg-white shadow transition-transform motion-reduce:transition-none',
            sm ? 'size-4' : 'size-5',
            checked ? (sm ? 'translate-x-4.5' : 'translate-x-5.5') : 'translate-x-0.5',
          )}
        />
      </button>
      {(label || description) && (
        <div className="flex flex-col">
          {label && (
            <label htmlFor={switchId} className="cursor-pointer text-sm font-medium text-ink">
              {label}
            </label>
          )}
          {description && (
            <span id={`${switchId}-desc`} className="text-sm text-muted">
              {description}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
