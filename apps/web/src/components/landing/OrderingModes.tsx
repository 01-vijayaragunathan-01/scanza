import { Check, MonitorSmartphone, NotebookPen, Smartphone } from 'lucide-react';
import { cn } from '@/lib/cn';
import { SectionHeading } from './SectionHeading';
import waiter from '../../../public/landing/waiter.webp';
import { SectionPhoto } from './SectionPhoto';

const channels = [
  {
    icon: NotebookPen,
    label: 'Waiter',
    summary:
      'Waiters take the order at the table on their phone, and it goes straight to the kitchen.',
    points: [
      'Orders tagged with the table',
      'Guests can call a waiter from the QR',
      'Live list of what to serve',
    ],
  },
  {
    icon: Smartphone,
    label: 'QR',
    summary:
      'Guests scan the QR on their table and order from their own phone. No app, no sign-up.',
    points: [
      'Menu with photos and prices',
      'Guests track their order live',
      'Sold-out dishes disappear at once',
    ],
    featured: true,
  },
  {
    icon: MonitorSmartphone,
    label: 'Kiosk',
    summary:
      'Guests order on a touchscreen at the entrance or counter and get an order number. Launching soon.',
    points: [
      'Dine in or takeaway',
      'Tablet, counter or floor kiosk',
      'Orders land in the kitchen and billing',
    ],
  },
];

/** The three ways to order. A restaurant turns on any combination and can change it at any time. */
export function OrderingModes() {
  return (
    <section aria-labelledby="modes-title" className="relative isolate py-24 sm:py-32">
      <SectionPhoto src={waiter} position="center 30%" />
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          id="modes-title"
          title="Choose how your tables order"
          lead="Waiters, the table QR, a self-order kiosk, or any mix of them. Change it whenever you like."
          align="center"
          className="mx-auto"
        />
        <ul className="mt-14 grid gap-5 [perspective:1200px] md:grid-cols-3">
          {channels.map((m) => {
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
                <h3 className="mt-5 text-4xl font-extrabold">{m.label} ordering</h3>
                <p className={cn('mt-2 leading-relaxed', m.featured ? 'opacity-80' : 'text-muted')}>
                  {m.summary}
                </p>
                <ul className="mt-6 space-y-2.5 text-sm">
                  {m.points.map((text) => (
                    <li key={text} className="flex items-center gap-2.5">
                      <Check
                        className="size-4 shrink-0 text-brand-500"
                        strokeWidth={3}
                        aria-hidden
                      />
                      <span>{text}</span>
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
