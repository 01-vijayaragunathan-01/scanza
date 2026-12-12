'use client';

import Image, { type StaticImageData } from 'next/image';
import { useRef } from 'react';
import { cn } from '@/lib/cn';
import { MOTION_OK, useIdleGsap } from '@/lib/gsap';
import chef from '../../../public/landing/chef.webp';
import diningRoom from '../../../public/landing/dining-room.webp';
import plated from '../../../public/landing/plated.webp';
import thali from '../../../public/landing/thali.webp';
import { SectionHeading } from './SectionHeading';

/*
 * The S: two stacked circular bowls (r 260) in a 1000 × 1180 box, upper centred (500, 330), lower (500, 850).
 * It starts inside card 1 (upper bowl, 30°), passes cards 2 and 3 (the bowls' outer sides) and ends inside
 * card 4 (lower bowl, 210°).
 */
const S_PATH =
  'M 725 200 A 260 260 0 0 0 500 70 A 260 260 0 0 0 240 330 A 260 260 0 0 0 500 590 ' +
  'A 260 260 0 0 1 760 850 A 260 260 0 0 1 500 1110 A 260 260 0 0 1 275 980';
const VIEW = { w: 1000, h: 1180 };
const CARD_W = 25; // % of the box width

type Step = {
  title: string;
  body: string;
  image: StaticImageData;
  alt: string;
  at: { x: number; y: number };
};

const steps: Step[] = [
  {
    title: 'Scan',
    body: 'Guests scan the QR on their table. The menu opens in the browser: no app, no sign-up, table already picked.',
    image: diningRoom,
    alt: 'A restaurant dining room with set tables',
    at: { x: 725, y: 200 },
  },
  {
    title: 'Discover',
    body: 'They browse your dishes with photos, prices and veg marks. Anything sold out disappears at once.',
    image: thali,
    alt: 'A thali with several curries on a steel plate',
    at: { x: 240, y: 330 },
  },
  {
    title: 'Dine',
    body: 'The order lands on the kitchen screen and the waiters’ phones, tagged with the table.',
    image: chef,
    alt: 'A chef cooking over a flaming wok',
    at: { x: 760, y: 850 },
  },
  {
    title: 'Pay',
    body: 'Everything the table ordered adds up on one bill. Guests pay at the counter, as they do today.',
    image: plated,
    alt: 'A plated dish on a restaurant table',
    at: { x: 275, y: 980 },
  },
];

/** Photo on the front, the step on the back. data-flipped="true" (the default, and without JS) shows the step. */
function FlipCard({ step, index, className }: { step: Step; index: number; className?: string }) {
  return (
    <div data-flip={index} data-flipped="true" className={cn('flip-card aspect-square', className)}>
      <div className="flip-inner">
        <div className="flip-face overflow-hidden">
          <Image src={step.image} alt={step.alt} fill sizes="18rem" className="object-cover" />
        </div>
        <div className="flip-face flip-back flex flex-col justify-end bg-surface p-6">
          <span className="font-heading text-sm font-bold text-brand-700 dark:text-brand-400">
            {index + 1}
          </span>
          <h3 className="mt-1 text-3xl font-extrabold tracking-tight text-ink">{step.title}</h3>
          <p className="mt-2 text-[0.95rem] leading-relaxed text-muted">{step.body}</p>
        </div>
      </div>
    </div>
  );
}

/** "How it works": the S line draws with scroll and each card flips and glows as the line reaches it. */
export function Journey() {
  const ref = useRef<HTMLElement>(null);

  useIdleGsap(ref, ({ gsap, ScrollTrigger }) => {
    const root = ref.current;
    if (!root) return;
    const mm = gsap.matchMedia();
    const setFlipped = (el: Element | null, on: boolean) =>
      el?.setAttribute('data-flipped', String(on));

    mm.add(`${MOTION_OK} and (min-width: 1024px)`, () => {
      const path = root.querySelector<SVGPathElement>('[data-s-progress]');
      const box = root.querySelector<HTMLElement>('[data-s-box]');
      if (!path || !box) return;
      const len = path.getTotalLength();
      const cards = steps.map((_, i) => box.querySelector(`[data-flip="${i}"]`));

      // Where along the line (0–1) each card's centre sits.
      const at = steps.map(({ at: p }) => {
        let best = 0;
        let bestD = Infinity;
        for (let i = 0; i <= 400; i++) {
          const pt = path.getPointAtLength((len * i) / 400);
          const d = (pt.x - p.x) ** 2 + (pt.y - p.y) ** 2;
          if (d < bestD) [best, bestD] = [i / 400, d];
        }
        return best;
      });

      cards.forEach((c) => setFlipped(c, false));
      gsap.set(path, { strokeDasharray: len, strokeDashoffset: len });
      const st = ScrollTrigger.create({
        trigger: box,
        start: 'top 70%',
        end: 'bottom 55%',
        scrub: 0.6,
        animation: gsap.to(path, { strokeDashoffset: 0, ease: 'none' }),
        onUpdate: (self) => cards.forEach((c, i) => setFlipped(c, self.progress >= at[i]!)),
      });
      return () => {
        st.kill();
        cards.forEach((c) => setFlipped(c, true));
      };
    });

    mm.add(`${MOTION_OK} and (max-width: 1023px)`, () => {
      const cards = gsap.utils.toArray<HTMLElement>('[data-rail] [data-flip]', root);
      const triggers = cards.map((c) => {
        setFlipped(c, false);
        return ScrollTrigger.create({
          trigger: c,
          start: 'top 65%',
          onEnter: () => setFlipped(c, true),
          onLeaveBack: () => setFlipped(c, false),
        });
      });
      gsap.fromTo(
        '[data-rail-fill]',
        { scaleY: 0 },
        {
          scaleY: 1,
          ease: 'none',
          transformOrigin: 'top center',
          scrollTrigger: {
            trigger: '[data-rail]',
            start: 'top 65%',
            end: 'bottom 65%',
            scrub: 0.5,
          },
        },
      );
      return () => {
        triggers.forEach((t) => t.kill());
        cards.forEach((c) => setFlipped(c, true));
      };
    });

    return () => mm.revert();
  });

  return (
    <section
      ref={ref}
      id="how-it-works"
      aria-labelledby="journey-title"
      className="relative scroll-mt-20 overflow-hidden py-24 sm:py-32"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          id="journey-title"
          title="From scan to served"
          lead="Follow one order from the moment a guest sits down to the moment they pay."
          align="center"
          className="mx-auto"
        />

        {/* Desktop: the S */}
        <div
          data-s-box
          className="relative mx-auto mt-16 hidden w-full lg:block"
          style={{ aspectRatio: `${VIEW.w} / ${VIEW.h}` }}
        >
          <svg
            viewBox={`0 0 ${VIEW.w} ${VIEW.h}`}
            className="absolute inset-0 size-full overflow-visible"
            aria-hidden
          >
            <path
              d={S_PATH}
              fill="none"
              stroke="var(--color-line)"
              strokeWidth="12"
              strokeLinecap="round"
            />
            <path
              data-s-progress
              d={S_PATH}
              fill="none"
              className="stroke-brand-500"
              strokeWidth="12"
              strokeLinecap="round"
            />
          </svg>
          {steps.map((s, i) => (
            <div
              key={s.title}
              className="absolute -translate-x-1/2 -translate-y-1/2"
              style={{
                left: `${(s.at.x / VIEW.w) * 100}%`,
                top: `${(s.at.y / VIEW.h) * 100}%`,
                width: `${CARD_W}%`,
              }}
            >
              <FlipCard step={s} index={i} />
            </div>
          ))}
        </div>

        {/* Phones and tablets: a rail */}
        <ol data-rail className="relative mx-auto mt-14 max-w-sm space-y-8 pl-8 lg:hidden">
          <span aria-hidden className="absolute bottom-6 left-1 top-6 w-1 rounded-full bg-line" />
          <span
            aria-hidden
            data-rail-fill
            className="absolute bottom-6 left-1 top-6 w-1 rounded-full bg-brand-500"
          />
          {steps.map((s, i) => (
            <li key={s.title}>
              <FlipCard step={s} index={i} />
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
