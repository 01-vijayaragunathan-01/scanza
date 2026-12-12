import Image from 'next/image';
import type { ReactNode } from 'react';
import {
  BarChart3,
  BellRing,
  ChefHat,
  Globe,
  NotebookPen,
  QrCode,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import plated from '../../../public/landing/plated.webp';
import { SectionHeading } from './SectionHeading';

/** Bento card. [data-card] cards tilt up into place as they scroll in and follow the pointer (LandingMotion). */
function Card({
  icon: Icon,
  title,
  body,
  className,
  children,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <li
      data-card
      className={cn(
        'spotlight group relative flex flex-col overflow-hidden rounded-[1.75rem] border border-line bg-surface p-7',
        'transition-[border-color,box-shadow] duration-300 hover:border-brand-500/50 hover:shadow-[0_30px_60px_-30px_rgb(0_128_111/0.45)]',
        className,
      )}
    >
      <span className="flex size-11 items-center justify-center rounded-2xl bg-background text-brand-700 ring-1 ring-line transition-colors duration-300 group-hover:bg-brand-500 group-hover:text-brand-950 dark:text-brand-400">
        <Icon className="size-5" aria-hidden />
      </span>
      <h3 className="mt-5 text-xl font-bold text-ink">{title}</h3>
      <p className="mt-2 max-w-md leading-relaxed text-muted">{body}</p>
      {children && <div className="mt-6 flex-1">{children}</div>}
    </li>
  );
}

/** A decorative QR-like pattern (not a scannable code). */
function FakeQr() {
  const cells: [number, number][] = [];
  for (let y = 0; y < 13; y++)
    for (let x = 0; x < 13; x++) {
      const inFinder = (x < 4 && y < 4) || (x > 8 && y < 4) || (x < 4 && y > 8);
      if (!inFinder && (x * 7 + y * 11 + x * y) % 3 === 0) cells.push([x, y]);
    }
  const finder = (x: number, y: number) => (
    <g key={`${x}-${y}`}>
      <rect
        x={x}
        y={y}
        width="3.4"
        height="3.4"
        rx="0.8"
        fill="none"
        stroke="currentColor"
        strokeWidth="0.8"
      />
      <rect x={x + 1.1} y={y + 1.1} width="1.2" height="1.2" rx="0.3" fill="currentColor" />
    </g>
  );
  return (
    <svg viewBox="-0.5 -0.5 14 14" className="size-full text-ink" aria-hidden>
      {cells.map(([x, y]) => (
        <rect
          key={`${x}-${y}`}
          x={x}
          y={y}
          width="0.82"
          height="0.82"
          rx="0.2"
          fill="currentColor"
        />
      ))}
      {finder(0, 0)}
      {finder(9.6, 0)}
      {finder(0, 9.6)}
    </svg>
  );
}

export function Features() {
  return (
    <section
      id="features"
      aria-labelledby="features-title"
      className="relative scroll-mt-20 py-24 sm:py-32"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          id="features-title"
          title="Everything between the menu and the bill"
          lead="One system for the guest at the table, the waiter on the floor and the cook at the pass."
        />

        <ul className="mt-14 grid gap-5 [perspective:1200px] md:grid-cols-2 lg:grid-cols-6">
          <Card
            icon={Globe}
            title="Your own website"
            body="A site at yourname.scanzaa.in with your menu, logo, colours and fonts. Change a price and it is live."
            className="lg:col-span-4"
          >
            <div className="relative h-56 overflow-hidden rounded-2xl border border-line bg-background shadow-card sm:h-64">
              <div className="flex items-center gap-2 border-b border-line px-4 py-2.5">
                <span className="size-2.5 rounded-full bg-[#ff5f57]" />
                <span className="size-2.5 rounded-full bg-[#febc2e]" />
                <span className="size-2.5 rounded-full bg-[#28c840]" />
                <span className="ml-3 truncate rounded-full bg-surface px-3 py-0.5 text-xs text-muted">
                  yourname.scanzaa.in
                </span>
              </div>
              <div className="relative h-full">
                <Image
                  src={plated}
                  alt="A plated dish on a restaurant table, as it might appear on your site"
                  fill
                  sizes="(min-width: 1024px) 40rem, 90vw"
                  className="object-cover transition-transform duration-700 group-hover:scale-105 motion-reduce:transition-none"
                />
              </div>
            </div>
          </Card>

          <Card
            icon={QrCode}
            title="QR table ordering"
            body="Every table gets its own QR code. Orders arrive tagged with the table."
            className="lg:col-span-2"
          >
            <div className="mx-auto w-40 rotate-[-4deg] rounded-2xl border border-line bg-background p-4 text-center shadow-pop transition-transform duration-500 group-hover:rotate-0 motion-reduce:transition-none">
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-muted">
                Scan to order
              </p>
              <div className="mx-auto mt-2 size-28">
                <FakeQr />
              </div>
              <p className="mt-2 font-heading text-lg font-extrabold text-ink">Table 12</p>
            </div>
          </Card>

          <Card
            icon={ChefHat}
            title="Kitchen display"
            body="Chefs see each dish the moment it is ordered. Sold out? One tap hides it."
            className="lg:col-span-2"
          >
            <ul className="space-y-2 text-sm">
              {[
                ['Paneer Tikka', 'Preparing', 'bg-amber-500/15 text-amber-700 dark:text-amber-300'],
                ['Veg Biryani', 'Ready', 'bg-brand-500/15 text-brand-800 dark:text-brand-300'],
                ['Masala Dosa', 'New', 'bg-sky-500/15 text-sky-700 dark:text-sky-300'],
              ].map(([dish, state, cls]) => (
                <li
                  key={dish}
                  className="flex items-center justify-between rounded-xl border border-line bg-background px-3 py-2.5"
                >
                  <span className="font-medium text-ink">{dish}</span>
                  <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold', cls)}>
                    {state}
                  </span>
                </li>
              ))}
            </ul>
          </Card>

          <Card
            icon={NotebookPen}
            title="Waiter app"
            body="Take orders for any table from a phone, see what is ready and mark it served."
            className="lg:col-span-2"
          >
            <ul className="space-y-2 text-sm">
              {[
                ['Table 4 is calling', BellRing],
                ['Table 9: food is ready', ChefHat],
              ].map(([text, Icon]) => {
                const I = Icon as LucideIcon;
                return (
                  <li
                    key={text as string}
                    className="flex items-center gap-3 rounded-xl border border-line bg-background px-3 py-2.5 transition-transform duration-300 group-hover:translate-x-1 motion-reduce:transition-none"
                  >
                    <span className="flex size-7 items-center justify-center rounded-full bg-brand-500/15 text-brand-700 dark:text-brand-300">
                      <I className="size-3.5" aria-hidden />
                    </span>
                    <span className="text-ink">{text as string}</span>
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card
            icon={BarChart3}
            title="Live orders and reports"
            body="Follow every order from placed to served, and see how many orders each waiter took and served."
            className="lg:col-span-2"
          >
            <div className="grid grid-cols-3 gap-2 text-center text-[11px] font-semibold text-muted">
              {['New', 'Cooking', 'Ready'].map((col, ci) => (
                <div key={col} className="rounded-xl border border-line bg-background p-2">
                  <p>{col}</p>
                  <div className="mt-2 space-y-1.5">
                    {Array.from({ length: 3 - ci }, (_, k) => (
                      <span
                        key={k}
                        className={cn(
                          'block h-3 rounded-md',
                          ci === 2 ? 'bg-brand-500/70' : 'bg-line',
                        )}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <Card
            icon={UsersRound}
            title="A login for every role"
            body="Owner, manager, waiter and chef each get their own login and see only what their job needs."
            className="md:col-span-2 lg:col-span-6"
          >
            <div className="flex flex-wrap gap-2">
              {['Owner', 'Manager', 'Waiter', 'Chef'].map((r) => (
                <span
                  key={r}
                  className="rounded-full border border-line bg-background px-4 py-1.5 text-sm font-medium text-ink"
                >
                  {r}
                </span>
              ))}
            </div>
          </Card>
        </ul>
      </div>
    </section>
  );
}
