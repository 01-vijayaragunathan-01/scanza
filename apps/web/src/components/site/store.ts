'use client';

import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  dishChoices,
  MAX_LINE_QUANTITY,
  MAX_ORDER_LINES,
  type DishPricingFields,
} from '@scanzaa/shared';

// ---------- table (sessionStorage: this tab, this visit) ----------

/** Set by /t/{qrToken} after a scan. */
export type TableContext = {
  qrToken: string;
  tableLabel: string;
  /** null in waiter-only restaurants (no session is opened by a scan). */
  sessionId: string | null;
};

const tableKey = (slug: string) => `scanzaa:table:${slug}`;

export function readTable(slug: string): TableContext | null {
  try {
    const raw = sessionStorage.getItem(tableKey(slug));
    return raw ? (JSON.parse(raw) as TableContext) : null;
  } catch {
    return null;
  }
}

export function saveTable(slug: string, table: TableContext) {
  try {
    sessionStorage.setItem(tableKey(slug), JSON.stringify(table));
  } catch {
    // Private mode / storage full: ordering still works for this page view.
  }
  window.dispatchEvent(new Event('scanzaa:table'));
}

export function clearTable(slug: string) {
  try {
    sessionStorage.removeItem(tableKey(slug));
  } catch {
    // ignore
  }
  window.dispatchEvent(new Event('scanzaa:table'));
}

/** The table this tab was opened from (undefined until read on the client, null when browsing). */
export function useTable(slug: string): TableContext | null | undefined {
  const [table, setTable] = useState<TableContext | null | undefined>(undefined);
  useEffect(() => {
    const read = () => setTable(readTable(slug));
    read();
    window.addEventListener('scanzaa:table', read);
    return () => window.removeEventListener('scanzaa:table', read);
  }, [slug]);
  return table;
}

// ---------- cart (localStorage, one cart per table QR) ----------

export type CartLine = {
  /** dishId + option + note: the same dish with a different portion or note is its own line. */
  key: string;
  dishId: string;
  /** The chosen option ("Half", "Gravy"), for dishes with choices (Prompt 30). */
  option?: string | undefined;
  name: string;
  isVeg: boolean;
  /** Menu price when added; the API recalculates every price when the order is placed. */
  pricePaise: number;
  quantity: number;
  note: string;
};

type CartState = {
  carts: Record<string, CartLine[]>;
  add: (qrToken: string, line: Omit<CartLine, 'key' | 'quantity'> & { quantity?: number }) => void;
  setQuantity: (qrToken: string, key: string, quantity: number) => void;
  clear: (qrToken: string) => void;
  /** Keep prices / names in step with the menu and drop dishes that are gone. */
  sync: (qrToken: string, dishes: Map<string, { name: string } & DishPricingFields>) => void;
};

const lineKey = (dishId: string, option: string | undefined, note: string) =>
  `${dishId}::${option ?? ''}::${note.trim().toLowerCase()}`;
const clamp = (n: number) => Math.max(0, Math.min(MAX_LINE_QUANTITY, Math.round(n)));

export const useCartStore = create<CartState>()(
  persist(
    (set) => ({
      carts: {},
      add: (qrToken, { quantity = 1, ...line }) =>
        set((s) => {
          const lines = s.carts[qrToken] ?? [];
          const note = line.note.trim();
          const key = lineKey(line.dishId, line.option, note);
          const existing = lines.find((l) => l.key === key);
          if (!existing && lines.length >= MAX_ORDER_LINES) return s;
          const next = existing
            ? lines.map((l) =>
                l.key === key ? { ...l, quantity: clamp(l.quantity + quantity) } : l,
              )
            : [...lines, { ...line, note, key, quantity: clamp(quantity) }];
          return { carts: { ...s.carts, [qrToken]: next } };
        }),
      setQuantity: (qrToken, key, quantity) =>
        set((s) => {
          const lines = s.carts[qrToken] ?? [];
          const q = clamp(quantity);
          const next =
            q === 0
              ? lines.filter((l) => l.key !== key)
              : lines.map((l) => (l.key === key ? { ...l, quantity: q } : l));
          return { carts: { ...s.carts, [qrToken]: next } };
        }),
      clear: (qrToken) =>
        set((s) => {
          const carts = { ...s.carts };
          delete carts[qrToken];
          return { carts };
        }),
      sync: (qrToken, dishes) =>
        set((s) => {
          const lines = s.carts[qrToken];
          if (!lines) return s;
          const next = lines.flatMap((l) => {
            const d = dishes.get(l.dishId);
            if (!d) return [];
            // A portion that was renamed or removed (or a dish that now has choices) leaves the cart.
            const choices = dishChoices(d);
            const chosen = choices.find((c) => c.name === l.option);
            if (choices.length ? !chosen : l.option) return [];
            return [{ ...l, name: d.name, pricePaise: chosen?.priceInPaise ?? d.priceInPaise }];
          });
          const same = JSON.stringify(next) === JSON.stringify(lines);
          return same ? s : { carts: { ...s.carts, [qrToken]: next } };
        }),
    }),
    {
      name: 'scanzaa-cart',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ carts: s.carts }),
    },
  ),
);

const EMPTY: CartLine[] = [];

/** The cart for one table QR, plus totals. */
export function useCart(qrToken: string | null | undefined) {
  const lines = useCartStore((s) => (qrToken ? (s.carts[qrToken] ?? EMPTY) : EMPTY));
  const count = lines.reduce((n, l) => n + l.quantity, 0);
  const subtotalPaise = lines.reduce((n, l) => n + l.quantity * l.pricePaise, 0);
  return { lines, count, subtotalPaise };
}
