'use client';

import {
  Children,
  cloneElement,
  isValidElement,
  type HTMLAttributes,
  type ReactElement,
  type ReactNode,
  type Ref,
} from 'react';
import { cn } from '@/lib/cn';

type SlotProps = HTMLAttributes<HTMLElement> & { children?: ReactNode; ref?: Ref<HTMLElement> };

/**
 * Minimal `asChild` helper: renders its single child element with the slot's props merged in
 * (className joined, event handlers chained, child props win otherwise). Lets <Button asChild><Link/></Button>
 * style a link as a button without nesting a <button> inside an <a>.
 */
export function Slot({ children, ...slotProps }: SlotProps) {
  const child = Children.only(children);
  if (!isValidElement(child)) return null;
  const el = child as ReactElement<Record<string, unknown>>;
  const childProps = el.props;
  const merged: Record<string, unknown> = { ...slotProps, ...childProps };

  for (const key of Object.keys(slotProps)) {
    const slotVal = (slotProps as Record<string, unknown>)[key];
    const childVal = childProps[key];
    if (/^on[A-Z]/.test(key) && typeof slotVal === 'function' && typeof childVal === 'function') {
      merged[key] = (...args: unknown[]) => {
        (childVal as (...a: unknown[]) => void)(...args);
        (slotVal as (...a: unknown[]) => void)(...args);
      };
    }
  }
  merged.className = cn(slotProps.className, childProps.className as string | undefined);
  if (slotProps.style || childProps.style) {
    merged.style = { ...slotProps.style, ...(childProps.style as object | undefined) };
  }
  return cloneElement(el, merged);
}
