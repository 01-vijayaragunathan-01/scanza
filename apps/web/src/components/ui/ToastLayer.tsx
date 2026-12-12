'use client';

import { useEffect, type ReactNode } from 'react';

const LAYER_ID = 'scanzaa-toast-layer';

/**
 * Native modals (<dialog>.showModal) live in the browser's top layer, above every z-index, so toasts
 * would sit under the backdrop. Toasts go in a manual popover (also top layer) that is re-raised
 * whenever a dialog opens. Without popover support it degrades to a plain fixed layer.
 */
export function raiseToastLayer() {
  const el = document.getElementById(LAYER_ID);
  if (!el || typeof el.showPopover !== 'function') return;
  if (el.matches(':popover-open')) el.hidePopover();
  el.showPopover();
}

export function ToastLayer({ children }: { children: ReactNode }) {
  useEffect(raiseToastLayer, []);
  return (
    <div
      id={LAYER_ID}
      popover="manual"
      className="pointer-events-none fixed inset-0 m-0 size-full max-h-none max-w-none overflow-visible border-0 bg-transparent p-0"
    >
      {children}
    </div>
  );
}
