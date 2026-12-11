import type { ComponentType } from 'react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { demoHref } from '@/config/site';
import {
  BiryaniBowl,
  ChaiGlass,
  ChefHat,
  DosaPlate,
  FilterCoffee,
  QrPhone,
  Samosas,
} from './art/FoodArt';
import { HeroMotion } from './HeroMotion';
import { HeroPhone, KitchenTicket } from './HeroPhone';

type Floater = { Art: ComponentType<{ className?: string }>; className: string; depth: number };

/** Positions are tuned per breakpoint so nothing covers the headline. Some hide on phones. */
const floaters: Floater[] = [
  {
    Art: DosaPlate,
    depth: 1.2,
    className:
      'right-[-6%] top-[52%] w-28 sm:right-[2%] sm:w-36 lg:left-[49%] lg:right-auto lg:top-[3%] lg:w-32',
  },
  {
    Art: FilterCoffee,
    depth: 0.7,
    className:
      'left-[-4%] top-[60%] w-20 sm:left-[4%] lg:left-auto lg:right-[0%] lg:top-[12%] lg:w-20',
  },
  { Art: QrPhone, depth: 1.5, className: 'hidden lg:block lg:left-[45%] lg:bottom-[3%] lg:w-16' },
  {
    Art: ChefHat,
    depth: 0.5,
    className:
      'hidden sm:block sm:left-[60%] sm:top-[1%] sm:w-24 lg:left-[33%] lg:top-[0%] lg:w-20',
  },
  {
    Art: BiryaniBowl,
    depth: 1,
    className:
      'right-[-8%] bottom-[2%] w-32 sm:right-[4%] sm:w-40 lg:right-[-2%] lg:bottom-[2%] lg:w-40',
  },
  {
    Art: ChaiGlass,
    depth: 0.8,
    className:
      'hidden sm:block sm:left-[6%] sm:bottom-[4%] sm:w-16 lg:left-[1%] lg:bottom-[1%] lg:w-14',
  },
  {
    Art: Samosas,
    depth: 1.3,
    className:
      'left-[-6%] bottom-[0%] w-28 sm:hidden lg:block lg:left-[26%] lg:bottom-[0%] lg:w-24',
  },
];

export function Hero() {
  return (
    <section aria-labelledby="hero-title" className="relative isolate overflow-hidden">
      {/* soft cyan blobs: radial gradients, not CSS blur (blur filters on big layers are costly on phones) */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            'radial-gradient(28rem 28rem at 0% 0%, rgb(165 243 252 / 0.55), transparent 70%),' +
            'radial-gradient(34rem 30rem at 100% 25%, rgb(207 250 254 / 0.9), transparent 70%),' +
            'radial-gradient(30rem 22rem at 45% 100%, rgb(207 250 254 / 0.7), transparent 70%)',
        }}
      />

      <HeroMotion className="relative mx-auto grid max-w-6xl gap-12 px-4 pb-20 pt-10 sm:px-6 sm:pt-16 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:gap-6 lg:px-8 lg:pb-28 lg:pt-20">
        {floaters.map(({ Art, className, depth }, i) => (
          <div
            key={i}
            data-depth={depth}
            aria-hidden
            className={cn('pointer-events-none absolute z-0 will-change-transform', className)}
          >
            <div data-float className="will-change-transform">
              <Art className="h-auto w-full" />
            </div>
          </div>
        ))}

        <div className="relative z-10 max-w-xl">
          <h1
            id="hero-title"
            className="text-[2.6rem] font-extrabold leading-[1.05] text-ink sm:text-6xl"
          >
            Guests scan, order, and your kitchen sees it instantly.
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-relaxed text-slate-600">
            Renza gives your restaurant its own website, a QR code on every table, a waiter app and
            a live kitchen screen. We set it up with you; you run it from one dashboard.
          </p>
          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg">
              <a href={demoHref()}>Get a demo</a>
            </Button>
            <Button asChild size="lg" variant="outline">
              <a href="#how-it-works">See how it works</a>
            </Button>
          </div>
          <p className="mt-5 text-sm text-muted">
            No app for guests to install. They pay at the counter as usual.
          </p>
        </div>

        <div className="relative z-10 mx-auto flex w-full max-w-md justify-center">
          <div data-hero-phone>
            <div data-depth="0.25">
              <HeroPhone />
            </div>
          </div>
          <div data-ticket className="absolute -bottom-6 left-0 sm:left-2 lg:-left-4 lg:bottom-12">
            <div data-depth="0.6">
              <KitchenTicket />
            </div>
          </div>
        </div>
      </HeroMotion>
    </section>
  );
}
