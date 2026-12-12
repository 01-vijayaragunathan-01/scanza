'use client';

import Link from 'next/link';
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { cn } from '@/lib/cn';
import { Button, type ButtonProps } from './Button';

export type MenuItem =
  | { label: string; icon?: ReactNode; href: string; danger?: boolean }
  | { label: string; icon?: ReactNode; onSelect: () => void; danger?: boolean };

export type MenuProps = {
  /** Accessible name for the trigger (e.g. "Account menu"). */
  label: string;
  /** What the trigger button shows. */
  trigger: ReactNode;
  triggerProps?: Omit<ButtonProps, 'onClick' | 'children'>;
  /** Non-interactive block at the top (e.g. who is signed in). */
  header?: ReactNode;
  items: readonly MenuItem[];
  align?: 'start' | 'end';
  className?: string;
};

/**
 * Dropdown menu button (WAI-ARIA menu button pattern): Enter/Space/↓ opens and focuses the first item,
 * ↑/↓/Home/End move, Esc closes and returns focus, Tab or a click outside closes.
 */
export function Menu({
  label,
  trigger,
  triggerProps,
  header,
  items,
  align = 'end',
  className,
}: MenuProps) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const menuItems = () =>
    Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);

  // Fixed to the viewport (not absolute), so a menu inside a scrolling table or card isn't clipped.
  const [pos, setPos] = useState<CSSProperties>({});
  const place = () => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const menuHeight = menuRef.current?.offsetHeight ?? 0;
    const below = rect.bottom + 8;
    const top =
      menuHeight && below + menuHeight > window.innerHeight - 8
        ? Math.max(8, rect.top - 8 - menuHeight) // not enough room below: open upwards
        : below;
    setPos(
      align === 'end'
        ? { top, right: Math.max(8, window.innerWidth - rect.right) }
        : { top, left: Math.max(8, rect.left) },
    );
  };

  useLayoutEffect(() => {
    if (open) place();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- place reads refs; re-run only when opening
  }, [open]);

  useEffect(() => {
    if (!open) return;
    menuItems()[0]?.focus();
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    // A fixed menu would drift away from its trigger: close on scroll / resize instead.
    const onMove = (e: Event) => {
      if (e.target instanceof Node && menuRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('scroll', onMove, true);
    window.addEventListener('resize', onMove);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('scroll', onMove, true);
      window.removeEventListener('resize', onMove);
    };
  }, [open]);

  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  };

  const onMenuKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const list = menuItems();
    const index = list.indexOf(document.activeElement as HTMLElement);
    const focusAt = (i: number) => list[(i + list.length) % list.length]?.focus();
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        focusAt(index + 1);
        break;
      case 'ArrowUp':
        e.preventDefault();
        focusAt(index - 1);
        break;
      case 'Home':
        e.preventDefault();
        focusAt(0);
        break;
      case 'End':
        e.preventDefault();
        focusAt(list.length - 1);
        break;
      case 'Escape':
        e.preventDefault();
        close(true);
        break;
      case 'Tab':
        setOpen(false);
        break;
    }
  };

  const itemClass = (danger?: boolean) =>
    cn(
      'h-10 w-full justify-start gap-3 px-3 font-normal',
      danger
        ? 'text-danger hover:bg-red-50 hover:text-danger dark:hover:bg-red-500/15'
        : 'text-ink',
    );

  return (
    <div ref={rootRef} className={cn('relative', className)}>
      <Button
        ref={triggerRef}
        variant="ghost"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? `${id}-menu` : undefined}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && !open) {
            e.preventDefault();
            setOpen(true);
          }
        }}
        {...triggerProps}
      >
        {trigger}
      </Button>
      {open && (
        <div
          ref={menuRef}
          id={`${id}-menu`}
          role="menu"
          aria-label={label}
          onKeyDown={onMenuKeyDown}
          style={pos}
          className={cn(
            'fixed z-50 w-64 max-w-[calc(100vw-1rem)] rounded-xl border border-line bg-card p-1.5 shadow-pop',
            'animate-pop-in motion-reduce:animate-none',
            align === 'end' ? 'origin-top-right' : 'origin-top-left',
          )}
        >
          {header && (
            <div className="mb-1 border-b border-line px-3 pb-2.5 pt-1.5" role="presentation">
              {header}
            </div>
          )}
          {items.map((item) =>
            'href' in item ? (
              <Button
                key={item.label}
                asChild
                variant="ghost"
                leftIcon={item.icon}
                className={itemClass(item.danger)}
              >
                <Link href={item.href} role="menuitem" tabIndex={-1} onClick={() => close(false)}>
                  {item.label}
                </Link>
              </Button>
            ) : (
              <Button
                key={item.label}
                variant="ghost"
                role="menuitem"
                tabIndex={-1}
                leftIcon={item.icon}
                className={itemClass(item.danger)}
                onClick={() => {
                  close(false);
                  item.onSelect();
                }}
              >
                {item.label}
              </Button>
            ),
          )}
        </div>
      )}
    </div>
  );
}
