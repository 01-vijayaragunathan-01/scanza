/**
 * Big statement whose words light up one by one as you scroll ([data-scrub-text], LandingMotion).
 * Without JS or with reduced motion it is simply shown in full.
 */
export function Statement() {
  return (
    <section aria-label="Why Scanzaa" className="py-24 sm:py-36">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <p
          data-scrub-text
          className="font-heading text-[clamp(1.9rem,4.6vw,3.6rem)] font-bold leading-[1.15] tracking-tight text-ink"
        >
          No paper tickets. No shouting across the pass. No guest waving for a menu. Every table
          orders from its own QR code, every dish lands on the kitchen screen, and every waiter
          knows which table is waiting. Your restaurant, running the way it should.
        </p>
      </div>
    </section>
  );
}
