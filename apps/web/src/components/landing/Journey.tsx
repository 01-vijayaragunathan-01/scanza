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
 * A free-hand S (not a geometric one): smooth cubic curves in a 1000 × 1400 box that start inside card 1 (top
 * right), swoop out to the left and drop into card 2, sweep back across to card 3 and end inside card 4. The cards
 * step down the page on alternating sides. Each join keeps the same tangent, so the line flows without kinks.
 */
const S_PATH =
  'M 800 190 C 610 40, 80 280, 220 520 ' +
  'C 346 736, 1010 560, 770 870 ' +
  'C 578 1118, 40 1000, 250 1210';
const VIEW = { w: 1000, h: 1400 };
const CARD_W = 24; // % of the box width
const STROKE = 22; // line width, viewBox units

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
    at: { x: 800, y: 190 },
  },
  {
    title: 'Discover',
    body: 'They browse your dishes with photos, prices and veg marks. Anything sold out disappears at once.',
    image: thali,
    alt: 'A thali with several curries on a steel plate',
    at: { x: 220, y: 520 },
  },
  {
    title: 'Dine',
    body: 'The order lands on the kitchen screen and the waiters’ phones, tagged with the table.',
    image: chef,
    alt: 'A chef cooking over a flaming wok',
    at: { x: 770, y: 870 },
  },
  {
    title: 'Pay',
    body: 'Everything the table ordered adds up on one bill. Guests pay at the counter, as they do today.',
    image: plated,
    alt: 'A plated dish on a restaurant table',
    at: { x: 250, y: 1210 },
  },
];

/** Photo on the front, the step on the back. data-flipped="true" (the default, and without JS) shows the step. */
function FlipCard({ step, index, className }: { step: Step; index: number; className?: string }) {
  return (
    <div data-flip={index} data-flipped="true" className={cn('flip-card aspect-[3/4]', className)}>
      <div className="flip-inner">
        <div className="flip-face overflow-hidden">
          <Image
            src={step.image}
            alt={step.alt}
            fill
            sizes="(min-width: 1024px) 24vw, 24rem"
            className="object-cover"
          />
        </div>
        <div className="flip-face flip-back flex flex-col justify-between bg-surface p-7 xl:p-9">
          <span className="font-heading text-7xl font-extrabold text-brand-600 dark:text-brand-500 xl:text-8xl">
            {String(index + 1).padStart(2, '0')}
          </span>
          <div>
            <h3 className="text-5xl font-extrabold text-ink xl:text-6xl">{step.title}</h3>
            <p className="mt-3 text-base leading-relaxed text-muted xl:text-lg">{step.body}</p>
          </div>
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

      // How far along the line (0–1) its drawn edge first touches each card: the card's box (in viewBox units,
      // 3:4) grown by half the stroke width. Card 1 holds the start of the line, so it is touched at once.
      const half = {
        w: (CARD_W / 100) * VIEW.w * 0.5 + STROKE / 2,
        h: (CARD_W / 100) * VIEW.w * (2 / 3) + STROKE / 2,
      };
      const touch = steps.map(({ at: c }) => {
        for (let i = 0; i <= 800; i++) {
          const pt = path.getPointAtLength((len * i) / 800);
          if (Math.abs(pt.x - c.x) <= half.w && Math.abs(pt.y - c.y) <= half.h) return i / 800;
        }
        return 1;
      });

      // Cards glide in from their own side (right-hand cards from the right) as they scroll into view.
      const slides = gsap.utils.toArray<HTMLElement>('[data-journey-in]', box).map((el) =>
        gsap.fromTo(
          el,
          {
            x: Number(el.dataset.journeyIn) * 280,
            rotate: Number(el.dataset.journeyIn) * 5,
            autoAlpha: 0,
          },
          {
            x: 0,
            rotate: 0,
            autoAlpha: 1,
            ease: 'power3.out',
            scrollTrigger: { trigger: el, start: 'top 95%', end: 'top 62%', scrub: 1 },
          },
        ),
      );

      cards.forEach((c) => setFlipped(c, false));
      gsap.set(path, { strokeDasharray: len, strokeDashoffset: len });
      const st = ScrollTrigger.create({
        trigger: box,
        start: 'top 55%',
        end: 'bottom 70%',
        scrub: 1.2,
        animation: gsap.to(path, { strokeDashoffset: 0, ease: 'none' }),
        // The card turns the moment the line touches it (and turns back if you scroll the line away again).
        onUpdate: (self) =>
          cards.forEach((c, i) => setFlipped(c, self.progress > Math.max(touch[i]!, 0.002))),
      });
      return () => {
        st.kill();
        slides.forEach((t) => t.scrollTrigger?.kill());
        cards.forEach((c) => setFlipped(c, true));
      };
    });

    mm.add(`${MOTION_OK} and (max-width: 1023px)`, () => {
      const cards = gsap.utils.toArray<HTMLElement>('[data-rail] [data-flip]', root);
      // Phones: cards slide in from alternate sides, then flip when the rail line reaches them.
      cards.forEach((c, i) =>
        gsap.fromTo(
          c,
          { x: i % 2 ? 90 : -90, autoAlpha: 0 },
          {
            x: 0,
            autoAlpha: 1,
            ease: 'power3.out',
            scrollTrigger: { trigger: c, start: 'top 98%', end: 'top 72%', scrub: 0.8 },
          },
        ),
      );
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
      </div>

      {/* Desktop: the S, edge to edge */}
      <div className="mx-auto mt-20 hidden w-full max-w-[1680px] px-6 lg:block xl:px-10">
        <div
          data-s-box
          className="relative w-full"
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
              strokeOpacity="0.6"
              strokeWidth={STROKE}
              strokeLinecap="round"
            />
            <path
              data-s-progress
              d={S_PATH}
              fill="none"
              className="stroke-brand-500"
              strokeWidth={STROKE}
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
              <div data-journey-in={s.at.x > VIEW.w / 2 ? 1 : -1}>
                <FlipCard step={s} index={i} />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:hidden">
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
