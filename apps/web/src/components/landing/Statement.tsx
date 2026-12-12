import chef from '../../../public/landing/chef.webp';
import { SectionPhoto } from './SectionPhoto';

/**
 * Big statement whose words light up one by one as you scroll ([data-scrub-text], LandingMotion).
 * Without JS or with reduced motion it is simply shown in full.
 */
export function Statement() {
  return (
    <section aria-label="Why Scanzaa" className="relative isolate py-24 sm:py-36">
      <SectionPhoto src={chef} position="center 40%" />
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <p
          data-scrub-text
          className="font-heading text-[clamp(2.6rem,6vw,5rem)] font-bold leading-[1.15] tracking-tight text-ink"
        >
          No paper tickets. No shouting across the pass. No guest waving for a menu. Every table
          orders from its own QR code, every dish lands on the kitchen screen, and every waiter
          knows which table is waiting. Your restaurant, running the way it should.
        </p>
      </div>
    </section>
  );
}
