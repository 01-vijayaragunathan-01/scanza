'use client';

import { useRef } from 'react';
import { inViewport, MOTION_OK, useIdleGsap } from '@/lib/gsap';
import { SectionHeading } from './SectionHeading';

const steps = [
  {
    title: 'Create your website',
    body: 'We set up your site with your name, logo, colours and ordering style.',
  },
  {
    title: 'Add your menu',
    body: 'Categories, dishes, prices, photos and veg or non-veg marks, all editable any time.',
  },
  {
    title: 'Print table QR codes',
    body: 'Download a ready-to-print sheet with one QR card per table.',
  },
  {
    title: 'Receive orders',
    body: 'Orders reach the kitchen and waiters the moment a guest taps “Place order”.',
  },
];

/** Four real steps in order, joined by a line that draws itself as you scroll. */
export function HowItWorks() {
  const ref = useRef<HTMLElement>(null);
  useIdleGsap(ref, ({ gsap }) => {
    const mm = gsap.matchMedia();
    mm.add(MOTION_OK, () => {
      if (ref.current && !inViewport(ref.current))
        gsap.from('[data-reveal]', {
          y: 28,
          autoAlpha: 0,
          duration: 0.7,
          ease: 'power3.out',
          stagger: 0.12,
          scrollTrigger: { trigger: ref.current, start: 'top 78%', once: true },
        });
      const scrollTrigger = {
        trigger: '[data-steps]',
        start: 'top 75%',
        end: 'bottom 55%',
        scrub: 0.6,
      };
      gsap.fromTo('[data-line-x]', { scaleX: 0 }, { scaleX: 1, ease: 'none', scrollTrigger });
      gsap.fromTo(
        '[data-line-y]',
        { scaleY: 0 },
        { scaleY: 1, ease: 'none', scrollTrigger: { ...scrollTrigger } },
      );
    });
    return () => mm.revert();
  });

  return (
    <section
      ref={ref}
      aria-labelledby="how-title"
      id="how-it-works"
      className="scroll-mt-20 py-20 sm:py-28"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <SectionHeading
          id="how-title"
          title="From sign-up to first order in four steps"
          lead="Most of the setup happens once. After that, your day is just the orders."
        />
        <div data-steps className="relative mt-16">
          {/* track + animated fill: vertical on phones, horizontal on desktop */}
          <div
            aria-hidden
            className="absolute bottom-6 left-[1.4rem] top-6 w-0.5 bg-brand-100 lg:hidden"
          >
            <div data-line-y className="h-full w-full origin-top bg-brand-500" />
          </div>
          <div
            aria-hidden
            className="absolute left-6 right-6 top-[1.4rem] hidden h-0.5 bg-brand-100 lg:block"
          >
            <div data-line-x className="h-full w-full origin-left bg-brand-500" />
          </div>
          <ol className="relative grid gap-10 lg:grid-cols-4 lg:gap-8">
            {steps.map((s, i) => (
              <li key={s.title} data-reveal className="relative flex gap-5 lg:block">
                <span className="relative z-10 flex size-12 shrink-0 items-center justify-center rounded-full bg-white font-heading text-lg font-extrabold text-brand-700 ring-2 ring-brand-500">
                  {i + 1}
                </span>
                <div className="lg:mt-6">
                  <h3 className="text-lg font-bold text-ink">{s.title}</h3>
                  <p className="mt-2 leading-relaxed text-slate-600">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
