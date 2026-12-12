import { Check, Minus, NotebookPen, Smartphone, Users } from 'lucide-react';
import { cn } from '@/lib/cn';
import { SectionHeading } from './SectionHeading';
import waiter from '../../../public/landing/waiter.webp';
import { SectionPhoto } from './SectionPhoto';

const modes = [
  {
    icon: Smartphone,
    label: 'Customer',
    summary: 'Guests order from the QR on their table. Waiters still see every order and serve it.',
    guestOrders: true,
    waiterOrders: false,
  },
  {
    icon: Users,
    label: 'Both',
    summary: 'Guests order from the QR, and waiters can add orders for any table as well.',
    guestOrders: true,
    waiterOrders: true,
    featured: true,
  },
  {
    icon: NotebookPen,
    label: 'Waiter',
    summary:
      'The QR shows the menu and a Call waiter button. Waiters take the order on their phone.',
    guestOrders: false,
    waiterOrders: true,
  },
];

/** The three ordering modes. A restaurant can switch at any time. */
export function OrderingModes() {
  return (
    <section aria-labelledby="modes-title" className="relative isolate py-24 sm:py-32">
      <SectionPhoto src={waiter} position="center 30%" />
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          id="modes-title"
          title="Choose how your tables order"
          lead="Pick a mode when we set you up, and switch whenever you like."
          align="center"
          className="mx-auto"
        />
        <ul className="mt-14 grid gap-5 [perspective:1200px] md:grid-cols-3">
          {modes.map((m) => {
            const Icon = m.icon;
            return (
              <li
                key={m.label}
                data-card
                className={cn(
                  'spotlight relative flex flex-col rounded-[1.75rem] border p-7',
                  m.featured
                    ? 'border-brand-500 bg-ink text-background dark:bg-brand-950 dark:text-ink'
                    : 'border-line bg-surface text-ink',
                )}
              >
                <Icon
                  className={cn(
                    'size-7',
                    m.featured ? 'text-brand-400' : 'text-brand-700 dark:text-brand-400',
                  )}
                  aria-hidden
                />
                <h3 className="mt-5 text-4xl font-extrabold">{m.label} mode</h3>
                <p className={cn('mt-2 leading-relaxed', m.featured ? 'opacity-80' : 'text-muted')}>
                  {m.summary}
                </p>
                <ul className="mt-6 space-y-2.5 text-sm">
                  {(
                    [
                      ['Guests order from the table QR', m.guestOrders],
                      ['Waiters take orders on their phone', m.waiterOrders],
                    ] as const
                  ).map(([text, on]) => (
                    <li key={text} className={cn('flex items-center gap-2.5', !on && 'opacity-55')}>
                      {on ? (
                        <Check
                          className="size-4 shrink-0 text-brand-500"
                          strokeWidth={3}
                          aria-hidden
                        />
                      ) : (
                        <Minus className="size-4 shrink-0" aria-hidden />
                      )}
                      <span>
                        <span className="sr-only">{on ? 'Yes: ' : 'No: '}</span>
                        {text}
                      </span>
                    </li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
