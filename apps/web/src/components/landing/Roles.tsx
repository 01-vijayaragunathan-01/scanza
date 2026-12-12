import Image, { type StaticImageData } from 'next/image';
import { Check } from 'lucide-react';
import chef from '../../../public/landing/chef.webp';
import manager from '../../../public/landing/manager.webp';
import owner from '../../../public/landing/owner.webp';
import waiter from '../../../public/landing/waiter.webp';
import { SectionHeading } from './SectionHeading';

type Role = { label: string; lead: string; points: string[]; image: StaticImageData; alt: string };

const roles: Role[] = [
  {
    label: 'Owner',
    lead: 'Your brand, your rules.',
    points: [
      'Edit the website theme and ordering mode',
      'Add managers, waiters and chefs',
      'Everything a manager can do',
    ],
    image: owner,
    alt: 'A restaurant owner standing in her bright dining room',
  },
  {
    label: 'Manager',
    lead: 'The whole floor at a glance.',
    points: [
      'Accept or cancel incoming orders',
      'Edit the menu, prices and tables',
      'See each waiter’s orders and serving times',
    ],
    image: manager,
    alt: 'A staff member with a notepad taking an order next to a guest holding the menu',
  },
  {
    label: 'Waiter',
    lead: 'Fewer trips, happier tables.',
    points: [
      'Take orders for any table',
      'Get told when a table calls or food is ready',
      'Mark dishes served',
    ],
    image: waiter,
    alt: 'A waiter carrying a plate of grilled fish to a table',
  },
  {
    label: 'Chef',
    lead: 'Every ticket, clear and in order.',
    points: [
      'See every new dish on the kitchen screen',
      'Mark each dish preparing or ready',
      'Mark a dish sold out in one tap',
    ],
    image: chef,
    alt: 'A chef cooking over a flaming wok in a restaurant kitchen',
  },
];

/**
 * One card per role. On wide screens the cards stick and stack as you scroll; LandingMotion shrinks and
 * dims the ones underneath ([data-stack-card]). Without JS they are simply a list.
 */
export function Roles() {
  return (
    <section aria-labelledby="roles-title" className="relative py-24 sm:py-32">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          id="roles-title"
          title="A screen for everyone who keeps the tables happy"
          lead="Each person signs in with their own login and sees exactly what their job needs."
        />
        <ol className="mt-14 space-y-6 md:space-y-10">
          {roles.map((r, i) => (
            <li
              key={r.label}
              data-stack-card
              className="md:sticky"
              style={{ top: `calc(6rem + ${i * 1.25}rem)` }}
            >
              <article className="grid overflow-hidden rounded-[2rem] border border-line bg-surface shadow-[0_-20px_60px_-40px_rgb(0_0_0/0.35)] md:grid-cols-[1fr_1.1fr]">
                <div className="relative aspect-[16/10] md:aspect-auto md:min-h-[22rem]">
                  <Image
                    src={r.image}
                    alt={r.alt}
                    fill
                    sizes="(min-width: 768px) 32rem, 100vw"
                    className="object-cover"
                  />
                </div>
                <div className="flex flex-col justify-center p-7 sm:p-10">
                  <p className="font-semibold text-brand-700 dark:text-brand-400">{r.label}</p>
                  <h3 className="mt-3 text-5xl font-extrabold tracking-tight text-ink sm:text-6xl">
                    {r.lead}
                  </h3>
                  <ul className="mt-6 space-y-3">
                    {r.points.map((p) => (
                      <li key={p} className="flex gap-3 text-ink/85">
                        <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-brand-500 text-brand-950">
                          <Check className="size-3.5" strokeWidth={3} aria-hidden />
                        </span>
                        {p}
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
