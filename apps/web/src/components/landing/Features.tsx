import {
  BarChart3,
  ChefHat,
  Globe,
  NotebookPen,
  QrCode,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import { Reveal } from './Reveal';
import { SectionHeading } from './SectionHeading';

const features: { icon: LucideIcon; title: string; body: string }[] = [
  {
    icon: Globe,
    title: 'Your own website',
    body: 'A site at yourname.renza.in with your menu, logo, colours and fonts. Change a price and it is live.',
  },
  {
    icon: QrCode,
    title: 'QR table ordering',
    body: 'Every table gets its own QR code. Guests order from their phone and the order arrives tagged with the table.',
  },
  {
    icon: NotebookPen,
    title: 'Waiter app',
    body: 'Waiters take orders for any table from a phone or tablet, see what is ready and mark it served.',
  },
  {
    icon: ChefHat,
    title: 'Kitchen display',
    body: 'Chefs see each dish the moment it is ordered and mark it preparing or ready. Sold out? One tap hides it.',
  },
  {
    icon: BarChart3,
    title: 'Live orders and reports',
    body: 'Follow every order from placed to served, and see how many orders each waiter took and served.',
  },
  {
    icon: UsersRound,
    title: 'A login for every role',
    body: 'Owner, manager, waiter and chef each get their own login and see only what their job needs.',
  },
];

export function Features() {
  return (
    <section
      aria-labelledby="features-title"
      id="features"
      className="scroll-mt-20 bg-surface py-20 sm:py-28"
    >
      <Reveal className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          id="features-title"
          title="Everything between the menu and the bill"
          lead="One system for the guest at the table, the waiter on the floor and the cook at the pass."
        />
        <ul className="mt-14 grid gap-x-10 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
          {features.map(({ icon: Icon, title, body }) => (
            <li key={title} data-reveal>
              <span className="flex size-11 items-center justify-center rounded-xl bg-white text-brand-700 shadow-card ring-1 ring-brand-100">
                <Icon className="size-5" aria-hidden />
              </span>
              <h3 className="mt-5 text-lg font-bold text-ink">{title}</h3>
              <p className="mt-2 leading-relaxed text-slate-600">{body}</p>
            </li>
          ))}
        </ul>
      </Reveal>
    </section>
  );
}
