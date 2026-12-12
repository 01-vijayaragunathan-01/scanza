import type { ButtonHTMLAttributes, Ref } from 'react';
import { cn } from '@/lib/cn';

/**
 * The tenant-site button: colours, radius, style (solid / outline / soft) and the hover shine all come from the
 * restaurant's theme (`.t-btn` rules in globals.css). The Scanzaa dashboards keep using `<Button>` from ui/.
 */
export function TenantButton({
  size = 'md',
  className,
  type = 'button',
  ref,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  size?: 'sm' | 'md' | 'lg';
  ref?: Ref<HTMLButtonElement>;
}) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        'btn-shine t-btn',
        size === 'sm' && 'h-8 px-3 text-sm',
        size === 'md' && 'h-10 px-4 text-sm',
        size === 'lg' && 'h-12 px-6 text-base',
        className,
      )}
      {...rest}
    />
  );
}
