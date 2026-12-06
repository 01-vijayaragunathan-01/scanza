'use client';

import { useEffect, useRef, type MouseEvent, type SyntheticEvent } from 'react';
import { raiseToastLayer } from './ToastLayer';

let openCount = 0;

/**
 * Drives a native <dialog> from an `open` prop: showModal() gives focus trapping, inert background,
 * Esc handling and top-layer stacking for free. Adds body scroll lock, backdrop-click close and
 * focus restore to whatever was focused before opening.
 */
export function useDialog(open: boolean, onClose: () => void, closeOnBackdrop = true) {
  const ref = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      const previouslyFocused = document.activeElement as HTMLElement | null;
      dialog.showModal();
      raiseToastLayer(); // keep toasts above the new modal
      // showModal() focuses the first focusable element (often the × button). Prefer an explicit
      // [data-autofocus], else the first form field; dialogs without fields keep the browser's choice.
      dialog
        .querySelector<HTMLElement>(
          '[data-autofocus], input:not([type=hidden]):not(:disabled), select:not(:disabled), textarea:not(:disabled)',
        )
        ?.focus();
      openCount += 1;
      document.documentElement.style.overflow = 'hidden';
      return () => {
        if (dialog.open) dialog.close();
        openCount -= 1;
        if (openCount === 0) document.documentElement.style.overflow = '';
        previouslyFocused?.focus?.();
      };
    }
    return undefined;
  }, [open]);

  return {
    ref,
    /** Esc: keep React in control of `open` instead of letting the browser close it. */
    onCancel: (e: SyntheticEvent) => {
      e.preventDefault();
      onCloseRef.current();
    },
    /** A click whose target is the <dialog> itself landed on the ::backdrop. */
    onClick: (e: MouseEvent<HTMLDialogElement>) => {
      if (closeOnBackdrop && e.target === e.currentTarget) onCloseRef.current();
    },
  };
}
