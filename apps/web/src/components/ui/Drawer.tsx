'use client';

import { useId, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Button } from './Button';
import { useDialog } from './useDialog';

const widths = { sm: 'sm:max-w-sm', md: 'sm:max-w-md', lg: 'sm:max-w-xl' };

export type DrawerProps = {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  side?: 'right' | 'left';
  size?: keyof typeof widths;
  className?: string;
};

/** Side panel (full width on phones) on the native <dialog>: same a11y as <Modal>. */
export function Drawer({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  side = 'right',
  size = 'md',
  className,
}: DrawerProps) {
  const id = useId();
  const dialog = useDialog(open, onClose);
  return (
    <dialog
      ref={dialog.ref}
      onCancel={dialog.onCancel}
      onClick={dialog.onClick}
      aria-labelledby={`${id}-title`}
      aria-describedby={description ? `${id}-desc` : undefined}
      className={cn(
        'fixed inset-y-0 m-0 h-dvh max-h-none w-full max-w-full bg-white p-0 text-ink shadow-pop open:flex open:flex-col',
        side === 'right'
          ? 'left-auto right-0 open:animate-slide-in-right'
          : 'left-0 right-auto open:animate-slide-in-left',
        'motion-reduce:open:animate-none',
        widths[size],
        className,
      )}
    >
      {open && (
        <>
          <header className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
            <div className="min-w-0">
              <h2 id={`${id}-title`} className="text-lg font-semibold">
                {title}
              </h2>
              {description && (
                <p id={`${id}-desc`} className="mt-0.5 text-sm text-muted">
                  {description}
                </p>
              )}
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="-mr-2 size-9"
              onClick={onClose}
              aria-label="Close"
            >
              <X />
            </Button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
          {footer && (
            <footer className="flex flex-col-reverse gap-2 border-t border-line px-5 py-3 sm:flex-row sm:justify-end">
              {footer}
            </footer>
          )}
        </>
      )}
    </dialog>
  );
}
