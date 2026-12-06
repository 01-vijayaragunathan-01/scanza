'use client';

import { useId, type InputHTMLAttributes, type ReactNode, type Ref } from 'react';
import { cn } from '@/lib/cn';
import { Field, controlBase, describedBy } from './Field';

export type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label?: ReactNode;
  hint?: ReactNode;
  error?: string;
  /** Icon or text shown inside the field on the left (e.g. a search icon, "₹"). */
  leading?: ReactNode;
  trailing?: ReactNode;
  wrapperClassName?: string;
  ref?: Ref<HTMLInputElement>;
};

/** Text input with label, hint and error. Works with react-hook-form's register() (forwards ref). */
export function Input({
  id,
  label,
  hint,
  error,
  leading,
  trailing,
  className,
  wrapperClassName,
  required,
  ref,
  ...rest
}: InputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  return (
    <Field
      id={inputId}
      label={label}
      hint={hint}
      error={error}
      required={required}
      className={wrapperClassName}
    >
      <div className="relative">
        {leading && (
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted [&_svg]:size-4">
            {leading}
          </span>
        )}
        <input
          ref={ref}
          id={inputId}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(inputId, error, hint)}
          className={cn(controlBase, 'h-10', leading && 'pl-9', trailing && 'pr-9', className)}
          {...rest}
        />
        {trailing && (
          <span className="absolute inset-y-0 right-3 flex items-center text-muted [&_svg]:size-4">
            {trailing}
          </span>
        )}
      </div>
    </Field>
  );
}
