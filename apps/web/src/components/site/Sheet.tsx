'use client';

import { useId, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useDialog } from '@/components/ui/useDialog';
import { cn } from '@/lib/cn';
import { TenantButton } from '@/components/tenant/TenantButton';

/**
 * Bottom sheet on phones, centred card on wider screens. A native <dialog> (focus trap, Esc, inert page) driven
 * by `open`; it lives inside the tenant root, so it picks up the restaurant's colours and fonts.
 */
export function Sheet({
  open,
  onClose,
  title,
  hideTitle,
  children,
  footer,
  media,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Keep the title for screen readers only (the content shows its own heading). */
  hideTitle?: boolean;
  children: ReactNode;
  footer?: ReactNode;
  /** Full-bleed block above the title (dish photo). */
  media?: ReactNode;
}) {
  const id = useId();
  const dialog = useDialog(open, onClose);
  return (
    <dialog
      ref={dialog.ref}
      onCancel={dialog.onCancel}
      onClick={dialog.onClick}
      aria-labelledby={`${id}-title`}
      className={cn(
        'mx-auto mt-auto mb-0 max-h-[92dvh] w-full max-w-none overflow-hidden rounded-t-2xl bg-(--t-bg) p-0 text-(--t-text) shadow-xl',
        'sm:m-auto sm:max-h-[calc(100dvh-4rem)] sm:max-w-lg sm:rounded-2xl',
        'backdrop:bg-black/50 open:flex open:flex-col',
        'open:animate-sheet-up sm:open:animate-pop-in motion-reduce:open:animate-none',
      )}
    >
      {open && (
        <>
          <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {media}
            <div className="sticky top-0 z-[1] flex items-start justify-between gap-3 bg-(--t-bg) px-5 pt-4 pb-2">
              <h2
                id={`${id}-title`}
                className={cn(
                  'font-(family-name:--t-font-heading) text-lg font-semibold',
                  hideTitle && 'sr-only',
                )}
              >
                {title}
              </h2>
              <TenantButton
                size="sm"
                onClick={onClose}
                aria-label="Close"
                // Focus the close button, not the first text field: no keyboard popping up on phones.
                data-autofocus
                className="ml-auto size-9 shrink-0 px-0"
              >
                <X className="size-4" aria-hidden />
              </TenantButton>
            </div>
            <div className="px-5 pb-5">{children}</div>
          </div>
          {footer && (
            <div className="border-t border-(--t-line) bg-(--t-bg) px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {footer}
            </div>
          )}
        </>
      )}
    </dialog>
  );
}

/** − 2 + control (TenantButtons) for a quantity. */
export function QuantityStepper({
  value,
  onChange,
  min = 0,
  max,
  label,
}: {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max: number;
  /** "Paneer Tikka": used in the buttons' accessible names. */
  label: string;
}) {
  return (
    <div
      className="inline-flex items-center gap-1"
      role="group"
      aria-label={`Quantity of ${label}`}
    >
      <TenantButton
        size="sm"
        className="size-8 px-0"
        onClick={() => onChange(value - 1)}
        disabled={value <= min}
        aria-label={value - 1 <= 0 && min === 0 ? `Remove ${label}` : `One less ${label}`}
      >
        −
      </TenantButton>
      <span className="w-8 text-center font-semibold tabular-nums" aria-live="polite">
        {value}
      </span>
      <TenantButton
        size="sm"
        className="size-8 px-0"
        onClick={() => onChange(value + 1)}
        disabled={value >= max}
        aria-label={`One more ${label}`}
      >
        +
      </TenantButton>
    </div>
  );
}
