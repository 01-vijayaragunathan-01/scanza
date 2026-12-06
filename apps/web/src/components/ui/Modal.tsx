'use client';

import { useId, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Button } from './Button';
import { useDialog } from './useDialog';

const widths = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' };

export type ModalProps = {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  /** Action row (buttons) pinned under the scrollable body. */
  footer?: ReactNode;
  size?: keyof typeof widths;
  /** Default true. Set false for forms that would lose input. */
  closeOnBackdrop?: boolean;
  /** Hide the × button (e.g. a dialog that must be answered). */
  hideClose?: boolean;
  className?: string;
};

/**
 * Accessible modal on the native <dialog> element: focus is trapped, Esc closes, the page behind is inert,
 * aria-labelledby/aria-describedby point at the title/description, focus returns to the trigger on close.
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  closeOnBackdrop = true,
  hideClose,
  className,
}: ModalProps) {
  const id = useId();
  const dialog = useDialog(open, onClose, closeOnBackdrop);
  return (
    <dialog
      ref={dialog.ref}
      onCancel={dialog.onCancel}
      onClick={dialog.onClick}
      aria-labelledby={`${id}-title`}
      aria-describedby={description ? `${id}-desc` : undefined}
      className={cn(
        'm-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-hidden rounded-2xl bg-white p-0 text-ink shadow-pop',
        'open:flex open:flex-col open:animate-pop-in motion-reduce:open:animate-none',
        widths[size],
        className,
      )}
    >
      {open && (
        <>
          <header className="flex items-start justify-between gap-4 px-5 pt-5 sm:px-6">
            <div className="min-w-0">
              <h2 id={`${id}-title`} className="text-lg font-semibold">
                {title}
              </h2>
              {description && (
                <p id={`${id}-desc`} className="mt-1 text-sm text-muted">
                  {description}
                </p>
              )}
            </div>
            {!hideClose && (
              <Button
                variant="ghost"
                size="icon"
                className="-mr-2 -mt-2 size-9"
                onClick={onClose}
                aria-label="Close"
              >
                <X />
              </Button>
            )}
          </header>
          {children && (
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6">{children}</div>
          )}
          {footer && (
            <footer className="flex flex-col-reverse gap-2 border-t border-line bg-surface/60 px-5 py-3 sm:flex-row sm:justify-end sm:px-6">
              {footer}
            </footer>
          )}
        </>
      )}
    </dialog>
  );
}
