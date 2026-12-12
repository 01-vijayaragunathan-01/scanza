'use client';

import Image, { type StaticImageData } from 'next/image';
import { useId, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { MOTION_OK, useIdleGsap } from '@/lib/gsap';
import bar from '../../../public/landing/places/bar.webp';
import cafe from '../../../public/landing/places/cafe.webp';
import family from '../../../public/landing/places/family.webp';
import fineDining from '../../../public/landing/places/fine-dining.webp';
import terrace from '../../../public/landing/places/terrace.webp';
import { SectionHeading } from './SectionHeading';

type Place = {
  name: string;
  image: StaticImageData;
  alt: string;
  body: string;
  /** Which ordering mode suits it (Restaurant.orderingMode). */
  orders: string;
};

const places: Place[] = [
  {
    name: 'Cafés',
    image: cafe,
    alt: 'A café with hanging bulbs over a long wooden table',
    body: 'Guests order from their table and pay at the counter, so nobody queues at the till. The barista sees every order with its table number.',
    orders: 'Guests order with the QR',
  },
  {
    name: 'Bars',
    image: bar,
    alt: 'A bartender preparing a cocktail at a dimly lit bar',
    body: 'Another round without waving for attention. Guests reorder from the QR, and your staff know exactly which table it goes to.',
    orders: 'QR and waiters together',
  },
  {
    name: 'Family restaurants',
    image: family,
    alt: 'A group of friends sharing dinner at a long table',
    body: 'Waiters take the big order on their phones, the table adds dessert from the QR later, and it all comes together on one bill.',
    orders: 'QR and waiters together',
  },
  {
    name: 'Fine dining',
    image: fineDining,
    alt: 'Elegant tables set in a warmly lit dining room',
    body: 'Your team takes every order at the table, as it always has. The kitchen screen shows each dish the moment it is keyed in.',
    orders: 'Waiters take the orders',
  },
  {
    name: 'Terraces',
    image: terrace,
    alt: 'Guests on wooden chairs at an outdoor terrace',
    body: 'However far the table is from the pass, it orders in a tap. The kitchen sees which table, and the waiter knows where to walk.',
    orders: 'Guests order with the QR',
  },
];

/**
 * "Made for every kind of place": tall photo panels (desktop) where the chosen one opens wide and its story shows
 * underneath; phones get a swipeable row with everything visible. Panels unveil from the bottom on scroll.
 */
export function Places() {
  const ref = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);
  const uid = useId();
  const place = places[active]!;

  useIdleGsap(ref, ({ gsap }) => {
    const root = ref.current;
    if (!root) return;
    const mm = gsap.matchMedia();
    mm.add(MOTION_OK, () => {
      const panels = gsap.utils.toArray<HTMLElement>('[data-place-photo]', root);
      gsap.fromTo(
        panels,
        { clipPath: 'inset(100% 0% 0% 0% round 1.75rem)' },
        {
          clipPath: 'inset(0% 0% 0% 0% round 1.75rem)',
          duration: 1.2,
          ease: 'expo.out',
          stagger: 0.09,
          scrollTrigger: { trigger: root, start: 'top 70%', once: true },
        },
      );
      gsap.fromTo(
        gsap.utils.toArray<HTMLElement>('[data-place-photo] img', root),
        { scale: 1.3 },
        {
          scale: 1,
          duration: 1.6,
          ease: 'expo.out',
          stagger: 0.09,
          scrollTrigger: { trigger: root, start: 'top 70%', once: true },
        },
      );
    });
    return () => mm.revert();
  });

  return (
    <section
      ref={ref}
      aria-labelledby="places-title"
      className="relative overflow-hidden py-24 sm:py-32"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          id="places-title"
          title="Made for every kind of place"
          lead="A café counter, a busy bar or a quiet dining room: choose how orders come in, and Scanzaa fits the way you already work."
        />
      </div>

      {/* Desktop: panels that open up */}
      <div className="mx-auto mt-16 hidden max-w-[1500px] px-6 lg:block xl:px-10">
        <div
          role="tablist"
          aria-label="Kinds of places"
          className="flex h-[34rem] gap-3 xl:h-[38rem]"
        >
          {places.map((p, i) => {
            const on = i === active;
            return (
              <button
                key={p.name}
                type="button"
                role="tab"
                id={`${uid}-tab-${i}`}
                aria-selected={on}
                aria-controls={`${uid}-panel`}
                tabIndex={on ? 0 : -1}
                onClick={() => setActive(i)}
                onMouseEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onKeyDown={(e) => {
                  const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
                  if (!step) return;
                  e.preventDefault();
                  const next = (i + step + places.length) % places.length;
                  document.getElementById(`${uid}-tab-${next}`)?.focus();
                }}
                className={cn(
                  'group flex min-w-0 flex-col text-left transition-[flex-grow] duration-700 ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none',
                  on ? 'grow-[5]' : 'grow',
                )}
                style={{ flexBasis: 0 }}
              >
                <span
                  data-place-photo
                  className="relative block w-full flex-1 overflow-hidden rounded-[1.75rem] bg-surface"
                >
                  <Image
                    src={p.image}
                    alt={p.alt}
                    fill
                    sizes="(min-width: 1500px) 900px, 60vw"
                    className={cn(
                      'object-cover transition-[filter,transform] duration-700',
                      on ? 'saturate-100' : 'saturate-[0.35] group-hover:saturate-75',
                    )}
                  />
                </span>
                <span
                  className={cn(
                    'mt-4 truncate font-heading text-2xl font-bold transition-colors',
                    on ? 'text-ink' : 'text-muted',
                  )}
                >
                  {p.name}
                </span>
              </button>
            );
          })}
        </div>

        <div
          id={`${uid}-panel`}
          role="tabpanel"
          aria-labelledby={`${uid}-tab-${active}`}
          className="mt-10 grid grid-cols-[1fr_1.4fr] items-start gap-12"
        >
          <h3 key={place.name} className="place-swap text-7xl font-extrabold text-ink xl:text-8xl">
            {place.name}
          </h3>
          <div key={`${place.name}-text`} className="place-swap">
            <p className="text-xl leading-relaxed text-muted">{place.body}</p>
            <p className="mt-5 font-semibold text-brand-700 dark:text-brand-400">{place.orders}</p>
          </div>
        </div>
      </div>

      {/* Phones and tablets: swipe */}
      <ul className="mt-12 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-4 sm:px-6 lg:hidden">
        {places.map((p) => (
          <li key={p.name} className="w-[78%] shrink-0 snap-center sm:w-[45%]">
            <div
              data-place-photo
              className="relative aspect-[3/4] overflow-hidden rounded-[1.75rem] bg-surface"
            >
              <Image
                src={p.image}
                alt={p.alt}
                fill
                sizes="(min-width: 640px) 45vw, 78vw"
                className="object-cover"
              />
            </div>
            <h3 className="mt-5 text-4xl font-extrabold text-ink">{p.name}</h3>
            <p className="mt-2 leading-relaxed text-muted">{p.body}</p>
            <p className="mt-3 text-sm font-semibold text-brand-700 dark:text-brand-400">
              {p.orders}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
