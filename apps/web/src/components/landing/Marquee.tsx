import { Fragment } from 'react';

const WORDS = ['Scan', 'Discover', 'Dine', 'Order', 'Cook', 'Serve'];

/** "SCAN ✦ DISCOVER ✦ DINE" band. CSS loop (stops under reduced motion); GSAP skews it with scroll speed. */
export function Marquee() {
  const row = (hidden: boolean) => (
    <div className="flex shrink-0 items-center gap-10 pr-10" aria-hidden={hidden || undefined}>
      {WORDS.map((w) => (
        <Fragment key={w}>
          <span className="font-heading text-4xl font-extrabold uppercase tracking-tight sm:text-6xl">
            {w}
          </span>
          <svg viewBox="0 0 24 24" className="size-7 shrink-0 text-brand-500 sm:size-9" aria-hidden>
            <path d="M12 0v24M0 12h24" stroke="currentColor" strokeWidth="3.2" />
          </svg>
        </Fragment>
      ))}
    </div>
  );
  return (
    <section aria-label="Scan, discover, dine" className="relative py-6 sm:py-10">
      <div
        data-marquee
        className="-rotate-2 border-y border-brand-500/30 bg-ink py-5 text-background dark:bg-brand-500 dark:text-brand-950"
      >
        <div className="flex overflow-hidden">
          <div className="marquee-track flex">
            {row(false)}
            {row(true)}
          </div>
        </div>
      </div>
    </section>
  );
}
