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

type Dish = {
  src: StaticImageData;
  alt: string;
  /** Position inside its side column (%), size (rem), tilt (deg), parallax speed. */
  top: number;
  inset: number;
  size: number;
  tilt: number;
  speed: number;
};

const left: Dish[] = [
  {
    src: dosa,
    alt: 'Masala dosa with chutneys',
    top: 6,
    inset: 10,
    size: 11,
    tilt: -6,
    speed: 0.18,
  },
  { src: curry, alt: 'Butter chicken', top: 30, inset: 58, size: 8, tilt: 5, speed: 0.32 },
  { src: idli, alt: 'Idli with sambar', top: 50, inset: 6, size: 10, tilt: -3, speed: 0.1 },
  {
    src: chai,
    alt: 'Chai poured into clay cups',
    top: 74,
    inset: 50,
    size: 10.5,
    tilt: 4,
    speed: 0.26,
  },
];
const right: Dish[] = [
  {
    src: tikkaNaan,
    alt: 'Chicken tikka masala with naan',
    top: 8,
    inset: 46,
    size: 10,
    tilt: 5,
    speed: 0.24,
  },
  { src: momos, alt: 'Steamed momos', top: 30, inset: 6, size: 11, tilt: -4, speed: 0.12 },
  { src: paneer, alt: 'Paneer tikka', top: 55, inset: 56, size: 8.5, tilt: 6, speed: 0.34 },
  { src: tandoori, alt: 'Tandoori chicken', top: 72, inset: 8, size: 10.5, tilt: -5, speed: 0.16 },
];

function FoodCard({ dish, side, i }: { dish: Dish; side: 'left' | 'right'; i: number }) {
  return (
    <div
      data-speed={dish.speed}
      className="absolute"
      style={{
        top: `${dish.top}%`,
        [side]: `${dish.inset}%`,
        width: `${dish.size}rem`,
      }}
    >
      <div
        className="hero-float aspect-square overflow-hidden rounded-[1.4rem] shadow-[0_24px_50px_-20px_rgb(0_0_0/0.45)] ring-1 ring-black/5 transition-transform duration-500 hover:scale-105 dark:ring-white/10"
        style={{ '--i': i, rotate: `${dish.tilt}deg` } as React.CSSProperties}
      >
        <Image
          src={dish.src}
          alt={dish.alt}
          sizes={`${dish.size}rem`}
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
  const words = ['Scan.', 'Discover.', 'Dine.'];
  return (
    <section
      aria-labelledby="hero-title"
      className="relative isolate overflow-hidden pb-16 pt-14 sm:pt-20 xl:min-h-[calc(100svh-4rem)] xl:pb-24"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-0 hidden w-[27%] xl:block"
      >
        {left.map((d, i) => (
          <FoodCard key={d.alt} dish={d} side="left" i={i} />
        ))}
      </div>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 right-0 hidden w-[27%] xl:block"
      >
        {right.map((d, i) => (
          <FoodCard key={d.alt} dish={d} side="right" i={i + 0.5} />
        ))}
      </div>

      <div className="relative mx-auto flex max-w-2xl flex-col items-center px-5 text-center xl:pt-10">
        <h1
          id="hero-title"
          className="text-[clamp(3.2rem,9vw,6.4rem)] font-extrabold leading-[0.92] tracking-[-0.045em] text-ink"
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
