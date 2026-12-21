import type { HTMLAttributes } from 'react';
import type { TenantTheme } from '@scanzaa/shared';
import { cn } from '@/lib/cn';
import { tenantFontClasses } from './fonts';
import { tenantRootProps } from './theme';

/**
 * Root of a tenant site (and of the wizard's live preview): sets the theme variables and fonts and is a CSS
 * container, so the components inside lay out by *its* width (`@md:`, `@3xl:`…) — the preview shows the phone
 * layout in a 375 px frame without a real phone-sized window.
 */
export function TenantRoot({
  theme,
  className,
  style,
  children,
  ...rest
}: HTMLAttributes<HTMLDivElement> & { theme: TenantTheme }) {
  const root = tenantRootProps(theme);
  return (
    <div
      {...rest}
      data-btn-style={root['data-btn-style']}
      data-btn-shine={root['data-btn-shine']}
      data-card-style={root['data-card-style']}
      style={{ ...root.style, ...style }}
      className={cn(
        tenantFontClasses,
        '@container bg-(--t-bg) font-(family-name:--t-font-body) text-(--t-text) antialiased',
        className,
      )}
    >
      {children}
    </div>
  );
}
