'use client';

import { useState } from 'react';
import { BellRing, Check, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { PhoneFrame } from './PhoneFrame';
import { Reveal } from './Reveal';
import { SectionHeading } from './SectionHeading';

type Mode = 'CUSTOMER_ONLY' | 'WAITER_ONLY' | 'BOTH';

/** RENZA.md Part 1 "Ordering modes". */
const modes: Record<
  Mode,
  { label: string; summary: string; guestOrders: boolean; waiterOrders: boolean }
> = {
  CUSTOMER_ONLY: {
    label: 'Customer',
    summary: 'Guests order from the QR on their table. Waiters still see every order and serve it.',
    guestOrders: true,
    waiterOrders: false,
  },
  WAITER_ONLY: {
    label: 'Waiter',
    summary:
      'The QR shows the menu and a Call waiter button. Waiters take the order on their phone.',
    guestOrders: false,
    waiterOrders: true,
  },
  BOTH: {
    label: 'Both',
    summary: 'Guests order from the QR, and waiters can add orders for any table as well.',
    guestOrders: true,
    waiterOrders: true,
  },
};

const menu = [
  { name: 'Paneer Tikka', price: 260 },
  { name: 'Veg Biryani', price: 220 },
  { name: 'Butter Naan', price: 50 },
  { name: 'Mango Lassi', price: 90 },
];

function GuestScreen({ canOrder }: { canOrder: boolean }) {
  return (
    <div className="flex h-full flex-col bg-white text-[13px] text-ink">
      <div className="bg-brand-800 px-4 pb-4 pt-8 text-white">
        <div className="flex items-center justify-between">
          <p className="font-heading text-base font-bold">The Lagoon Café</p>
          <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold">
            Table 7
          </span>
        </div>
      </div>
      <ul className="flex-1 space-y-2 p-4">
        {menu.map((d) => (
          <li
            key={d.name}
            className="flex items-center justify-between rounded-xl p-2.5 ring-1 ring-line"
          >
            <div>
              <p className="font-semibold">{d.name}</p>
              <p className="text-[12px] text-muted">₹{d.price}</p>
            </div>
            {canOrder && (
              <span className="inline-flex size-7 items-center justify-center rounded-lg bg-brand-700 text-white">
                <Plus className="size-4" aria-hidden />
              </span>
            )}
          </li>
        ))}
      </ul>
      {canOrder ? (
        <div className="m-3 rounded-xl bg-brand-700 px-4 py-3 text-center font-semibold text-white">
          Place order
        </div>
      ) : (
        <div className="m-3 flex items-center justify-center gap-2 rounded-xl border-2 border-brand-700 px-4 py-3 font-semibold text-brand-800">
          <BellRing className="size-4" aria-hidden />
          Call waiter
        </div>
      )}
    </div>
  );
}

export function OrderingModes() {
  const [mode, setMode] = useState<Mode>('BOTH');
  const m = modes[mode];
  return (
    <section aria-labelledby="modes-title" className="bg-surface py-20 sm:py-28">
      <Reveal className="mx-auto grid max-w-6xl items-center gap-14 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
        <div>
          <SectionHeading
            id="modes-title"
            title="Choose who takes the order"
            lead="Every restaurant works differently. Pick an ordering mode and change it whenever you like."
          />
          <div
            data-reveal
            role="group"
            aria-label="Ordering mode"
            className="mt-8 inline-flex rounded-xl bg-white p-1 shadow-card ring-1 ring-line"
          >
            {(Object.keys(modes) as Mode[]).map((k) => (
              <Button
                key={k}
                size="sm"
                variant={k === mode ? 'primary' : 'ghost'}
                aria-pressed={k === mode}
                onClick={() => setMode(k)}
                className="min-w-24"
              >
                {modes[k].label}
              </Button>
            ))}
          </div>
          <p
            data-reveal
            className="mt-6 min-h-14 max-w-md text-lg leading-relaxed text-slate-700"
            aria-live="polite"
          >
            {m.summary}
          </p>
          <dl data-reveal className="mt-6 space-y-3">
            {[
              ['Guests order from the table QR', m.guestOrders],
              ['Waiters take orders on their phone', m.waiterOrders],
            ].map(([label, on]) => (
              <div key={label as string} className="flex items-center gap-3">
                <dt className="sr-only">{label as string}</dt>
                <dd
                  className={cn(
                    'flex size-6 items-center justify-center rounded-full',
                    on ? 'bg-green-100 text-green-800' : 'bg-slate-100 text-slate-500',
                  )}
                >
                  {on ? (
                    <Check className="size-4" aria-label="Yes" />
                  ) : (
                    <X className="size-4" aria-label="No" />
                  )}
                </dd>
                <span
                  aria-hidden
                  className={cn('font-medium', on ? 'text-ink' : 'text-muted line-through')}
                >
                  {label as string}
                </span>
              </div>
            ))}
          </dl>
        </div>
        <div data-reveal className="flex justify-center">
          <PhoneFrame>
            <div key={mode} className="h-full motion-safe:animate-pop-in">
              <GuestScreen canOrder={m.guestOrders} />
            </div>
          </PhoneFrame>
        </div>
      </Reveal>
    </section>
  );
}
