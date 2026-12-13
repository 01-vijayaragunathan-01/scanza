import Image, { type StaticImageData } from 'next/image';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import chai from '../../../public/landing/food/chai.webp';
import curry from '../../../public/landing/food/curry.webp';
import dosa from '../../../public/landing/food/dosa.webp';
import idli from '../../../public/landing/food/idli.webp';
import momos from '../../../public/landing/food/momos.webp';
import paneer from '../../../public/landing/food/paneer.webp';
import tandoori from '../../../public/landing/food/tandoori.webp';
import tikkaNaan from '../../../public/landing/food/tikka-naan.webp';
import heroScene from '../../../public/landing/hero-scene.webp';

type Dish = {
  src: StaticImageData;
  alt: string;
  /** Position inside its side column (%), tilt (deg), parallax speed. */
  top: number;
  inset: number;
  tilt: number;
  speed: number;
  /** Outer cards are large, inner ones (nearer the text) smaller. */
  big: boolean;
};

/** Width grows with the screen; the inner cards stay clear of the text down to 1280 px. */
const width = (big: boolean) =>
  big ? 'clamp(10rem, 14.5vw, 19.5rem)' : 'clamp(8rem, 10.5vw, 14.5rem)';

const left: Dish[] = [
  {
    src: dosa,
    alt: 'Masala dosa with chutneys',
    top: 3,
    inset: 4,
    tilt: -6,
    speed: 0.18,
    big: true,
  },
  { src: curry, alt: 'Butter chicken', top: 27, inset: 56, tilt: 5, speed: 0.32, big: false },
  { src: idli, alt: 'Idli with sambar', top: 47, inset: 2, tilt: -3, speed: 0.1, big: true },
  {
    src: chai,
    alt: 'Chai poured into clay cups',
    top: 74,
    inset: 52,
    tilt: 4,
    speed: 0.26,
    big: false,
  },
];
const right: Dish[] = [
  {
    src: tikkaNaan,
    alt: 'Chicken tikka masala with naan',
    top: 5,
    inset: 54,
    tilt: 5,
    speed: 0.24,
    big: false,
  },
  { src: momos, alt: 'Steamed momos', top: 24, inset: 3, tilt: -4, speed: 0.12, big: true },
  { src: paneer, alt: 'Paneer tikka', top: 52, inset: 56, tilt: 6, speed: 0.34, big: false },
  { src: tandoori, alt: 'Tandoori chicken', top: 66, inset: 4, tilt: -5, speed: 0.16, big: true },
];

function FoodCard({ dish, side, i }: { dish: Dish; side: 'left' | 'right'; i: number }) {
  return (
    <div
      data-speed={dish.speed}
      className="absolute"
      style={{
        top: `${dish.top}%`,
        [side]: `${dish.inset}%`,
        width: width(dish.big),
      }}
    >
      <div
        className="hero-float aspect-square overflow-hidden rounded-[1.75rem] shadow-[0_30px_60px_-24px_rgb(0_0_0/0.5)] ring-1 ring-black/5 transition-transform duration-500 hover:scale-105 dark:ring-white/10"
        style={{ '--i': i, rotate: `${dish.tilt}deg` } as React.CSSProperties}
      >
        <Image
          src={dish.src}
          alt={dish.alt}
          sizes={dish.big ? '19.5rem' : '14.5rem'}
          className="size-full object-cover"
        />
      </div>
    </div>
  );
}

/**
 * Hero: the message in the middle, square food photos floating on both sides (xl+). Smaller screens get the
 * same photos as a slow strip under the text. Headline words rise in with CSS, so nothing waits for JS.
 */
export function Hero() {
  const words = ['Scan', 'Discover', 'Dine'];
  return (
    <section
      aria-labelledby="hero-title"
      className="relative isolate overflow-hidden pb-16 pt-14 sm:pt-20 xl:min-h-[max(calc(100svh-4rem),48rem)] xl:pb-24"
    >
      {/* Faint grid behind everything, fading out towards the edges. */}
      {/* Guests scanning table QR codes in a restaurant, at 20 %, faded at the edges; the grid sits on top. */}
      <div aria-hidden className="hero-scene pointer-events-none absolute inset-0 -z-10">
        <Image
          src={heroScene}
          alt=""
          fill
          sizes="100vw"
          quality={70}
          placeholder="blur"
          className="object-cover opacity-20"
        />
      </div>
      <div aria-hidden className="hero-grid pointer-events-none absolute inset-0 -z-10" />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-0 hidden w-[28%] xl:block"
      >
        {left.map((d, i) => (
          <FoodCard key={d.alt} dish={d} side="left" i={i} />
        ))}
      </div>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 right-0 hidden w-[28%] xl:block"
      >
        {right.map((d, i) => (
          <FoodCard key={d.alt} dish={d} side="right" i={i + 0.5} />
        ))}
      </div>

      <div className="relative mx-auto flex max-w-2xl flex-col items-center px-5 text-center xl:pt-10">
        <h1
          id="hero-title"
          className="text-[clamp(4.6rem,12vw,9.6rem)] font-extrabold leading-[0.92] tracking-[-0.045em] text-ink"
        >
          {words.map((word, i) => (
            <span key={word} className="block overflow-hidden pb-[0.06em]">
              <span
                className={`hero-word inline-block ${i === 2 ? 'text-brand-600 dark:text-brand-500' : ''}`}
                style={{ '--i': i } as React.CSSProperties}
              >
                {word}
              </span>
            </span>
          ))}
        </h1>
        <p
          className="hero-rise mt-8 max-w-xl text-lg leading-relaxed text-muted sm:text-xl"
          style={{ '--i': 3 } as React.CSSProperties}
        >
          Your guests scan the QR on their table, browse your menu and order. The kitchen sees it
          the moment they tap, and your waiters know exactly which table is waiting.
        </p>
        <div
          className="hero-rise mt-10 flex flex-wrap justify-center gap-3"
          style={{ '--i': 4 } as React.CSSProperties}
        >
          <Button asChild size="lg" className="rounded-full">
            <a href="#demo">
              Get a free demo <ArrowRight aria-hidden />
            </a>
          </Button>
          <Button asChild size="lg" variant="outline" className="rounded-full">
            <a href="#how-it-works">See how it works</a>
          </Button>
        </div>
      </div>

      {/* Below xl: the same dishes drift past in a strip. */}
      <div aria-hidden className="mt-14 flex overflow-hidden xl:hidden">
        <div className="marquee-track flex shrink-0 gap-4 pr-4">
          {[...left, ...right, ...left, ...right].map((d, i) => (
            <div
              key={`${d.alt}-${i}`}
              className="aspect-square w-32 shrink-0 overflow-hidden rounded-[1.2rem] sm:w-40"
              style={{ rotate: `${i % 2 ? 3 : -3}deg` }}
            >
              <Image src={d.src} alt="" sizes="10rem" className="size-full object-cover" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
