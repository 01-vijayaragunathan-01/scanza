'use client';

import { Check } from 'lucide-react';
import { Tabs } from '@/components/ui/Tabs';
import { cn } from '@/lib/cn';
import { Reveal } from './Reveal';
import { SectionHeading } from './SectionHeading';

type Role = { id: string; label: string; points: string[]; mockup: React.ReactNode };

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-2xl bg-white shadow-[0_24px_48px_-24px_rgb(8_51_68/0.35)] ring-1 ring-line">
      <div className="flex items-center gap-1.5 border-b border-line bg-surface px-4 py-2.5">
        <span className="size-2.5 rounded-full bg-slate-300" />
        <span className="size-2.5 rounded-full bg-slate-300" />
        <span className="size-2.5 rounded-full bg-slate-300" />
        <span className="ml-3 text-xs font-medium text-muted">{title}</span>
      </div>
      <div className="p-4 text-sm">{children}</div>
    </div>
  );
}

const pill = (tone: 'brand' | 'amber' | 'green' | 'slate') =>
  cn(
    'rounded-full px-2 py-0.5 text-xs font-semibold',
    tone === 'brand' && 'bg-brand-50 text-brand-800',
    tone === 'amber' && 'bg-amber-50 text-amber-800',
    tone === 'green' && 'bg-green-50 text-green-800',
    tone === 'slate' && 'bg-slate-100 text-slate-700',
  );

const roles: Role[] = [
  {
    id: 'owner',
    label: 'Owner',
    points: [
      'Edit the website theme and ordering mode',
      'Add managers, waiters and chefs',
      'Everything a manager can do',
    ],
    mockup: (
      <Panel title="Settings">
        <p className="font-semibold text-ink">Theme</p>
        <div className="mt-2 flex gap-2">
          {['#9a3412', '#0e7490', '#166534', '#6b21a8'].map((c, i) => (
            <span
              key={c}
              className={cn('size-8 rounded-lg', i === 1 && 'ring-2 ring-ink ring-offset-2')}
              style={{ background: c }}
            />
          ))}
        </div>
        <p className="mt-5 font-semibold text-ink">Staff</p>
        <ul className="mt-2 divide-y divide-line">
          {[
            ['Manager', 'brand'],
            ['Waiter', 'slate'],
            ['Chef', 'amber'],
          ].map(([r, t], i) => (
            <li key={r} className="flex items-center justify-between py-2">
              <span className="h-2.5 rounded bg-slate-200" style={{ width: `${70 - i * 12}px` }} />
              <span className={pill(t as 'brand')}>{r}</span>
            </li>
          ))}
        </ul>
      </Panel>
    ),
  },
  {
    id: 'manager',
    label: 'Manager',
    points: [
      'Accept or cancel incoming orders',
      'Edit the menu, prices and tables',
      'See each waiter’s orders and serving times',
    ],
    mockup: (
      <Panel title="Live orders">
        <ul className="space-y-2">
          {[
            ['Table 2', 'New', 'brand'],
            ['Table 9', 'Preparing', 'amber'],
            ['Table 5', 'Ready', 'green'],
            ['Table 1', 'Served', 'slate'],
          ].map(([t, s, tone]) => (
            <li
              key={t}
              className="flex items-center justify-between rounded-xl p-3 ring-1 ring-line"
            >
              <span className="font-semibold text-ink">{t}</span>
              <span className={pill(tone as 'brand')}>{s}</span>
            </li>
          ))}
        </ul>
      </Panel>
    ),
  },
  {
    id: 'waiter',
    label: 'Waiter',
    points: [
      'Take orders for any table',
      'Get told when a table calls or food is ready',
      'Mark orders served',
    ],
    mockup: (
      <Panel title="My tables">
        <div className="grid grid-cols-3 gap-2">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div
              key={n}
              className={cn(
                'rounded-xl p-3 text-center font-semibold ring-1',
                n === 5
                  ? 'bg-green-50 text-green-800 ring-green-200'
                  : n === 3
                    ? 'bg-brand-50 text-brand-800 ring-brand-200'
                    : 'text-ink ring-line',
              )}
            >
              T{n}
              <p className="mt-1 text-[11px] font-medium">
                {n === 5 ? 'Ready' : n === 3 ? 'Calling' : ' '}
              </p>
            </div>
          ))}
        </div>
      </Panel>
    ),
  },
  {
    id: 'chef',
    label: 'Chef',
    points: [
      'See every new dish on the kitchen screen',
      'Mark each dish preparing or ready',
      'Mark a dish sold out in one tap',
    ],
    mockup: (
      <Panel title="Kitchen display">
        <div className="grid grid-cols-2 gap-3">
          {[
            ['Table 2', ['Paneer Tikka', 'Veg Biryani'], 'New'],
            ['Table 9', ['Masala Dosa ×2'], 'Preparing'],
          ].map(([t, items, s]) => (
            <div key={t as string} className="rounded-xl p-3 ring-1 ring-line">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-ink">{t as string}</span>
                <span className={pill(s === 'New' ? 'brand' : 'amber')}>{s as string}</span>
              </div>
              <ul className="mt-2 space-y-1 text-slate-700">
                {(items as string[]).map((i) => (
                  <li key={i}>{i}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Panel>
    ),
  },
];

export function Roles() {
  return (
    <section aria-labelledby="roles-title" className="py-20 sm:py-28">
      <Reveal className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          id="roles-title"
          title="A dashboard for each person on your team"
          lead="Everyone logs in with their own account and sees only the tools for their job."
        />
        <div data-reveal className="mt-10">
          <Tabs
            label="Roles"
            items={roles.map((r) => ({
              id: r.id,
              label: r.label,
              content: (
                <div className="grid items-start gap-8 pt-4 md:grid-cols-[1fr_1.2fr]">
                  <ul className="space-y-3">
                    {r.points.map((p) => (
                      <li key={p} className="flex gap-3 text-slate-700">
                        <Check className="mt-0.5 size-5 shrink-0 text-brand-700" aria-hidden />
                        {p}
                      </li>
                    ))}
                  </ul>
                  <div aria-hidden>{r.mockup}</div>
                </div>
              ),
            }))}
          />
        </div>
      </Reveal>
    </section>
  );
}
