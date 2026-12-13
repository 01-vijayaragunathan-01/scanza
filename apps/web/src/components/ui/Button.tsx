'use client';

import {
  Children,
  cloneElement,
  isValidElement,
  type ButtonHTMLAttributes,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react';
import { cn } from '@/lib/cn';
import { Slot } from './Slot';
import { Spinner } from './Spinner';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

const base =
  'btn-shine inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium ' +
  'transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 dark:focus-visible:outline-brand-400 ' +
  'disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 ' +
  '[&_svg]:shrink-0';

/** Primary is the logo teal (#479087) with brand-950 text (7.4:1, WCAG AA); other text on white uses brand-700+. */
const variants: Record<ButtonVariant, string> = {
  primary:
    'bg-brand-500 font-semibold text-brand-950 shadow-sm shadow-brand-500/30 hover:bg-brand-400 active:bg-brand-600',
  secondary:
    'bg-brand-50 text-brand-800 hover:bg-brand-100 active:bg-brand-200 dark:bg-brand-950 dark:text-brand-200 dark:hover:bg-brand-900 dark:active:bg-brand-500/25',
  outline:
    'border border-line bg-background text-ink hover:border-brand-300 hover:bg-brand-50/50 dark:hover:border-brand-700 dark:hover:bg-brand-950/60',
  ghost: 'text-ink hover:bg-surface active:bg-brand-50 dark:active:bg-brand-950',
  danger: 'bg-danger text-white shadow-sm hover:bg-danger-hover',
};

const sizes: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-sm [&_svg]:size-4',
  md: 'h-10 px-4 text-sm [&_svg]:size-4',
  lg: 'h-12 px-6 text-base [&_svg]:size-5',
  icon: 'size-10 [&_svg]:size-5',
};

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Shows a spinner, disables the button and sets aria-busy. */
  loading?: boolean;
  /** Render the single child (e.g. a Next <Link>) with button styling instead of a <button>. */
  asChild?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  ref?: Ref<HTMLButtonElement>;
};

/** The only button in the app (SCANZAA.md Rule 18): every variant carries the Part 8 hover shine. */
export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  asChild = false,
  leftIcon,
  rightIcon,
  className,
  children,
  disabled,
  type,
  ref,
  ...rest
}: ButtonProps) {
  const classes = cn(base, variants[variant], sizes[size], className);

  if (asChild) {
    // Put the icons inside the child (e.g. <Link>) so the rendered element stays a single <a>.
    const child = Children.only(children);
    const content =
      isValidElement(child) && (leftIcon || rightIcon)
        ? cloneElement(
            child as ReactElement<{ children?: ReactNode }>,
            undefined,
            <>
              {leftIcon}
              {(child as ReactElement<{ children?: ReactNode }>).props.children}
              {rightIcon}
            </>,
          )
        : child;
    return (
      <Slot className={classes} aria-disabled={disabled || loading || undefined} {...rest}>
        {content}
      </Slot>
    );
  }

  return (
    <button
      ref={ref}
      type={type ?? 'button'}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Spinner /> : leftIcon}
      {children}
      {!loading && rightIcon}
    </button>
  );
}
