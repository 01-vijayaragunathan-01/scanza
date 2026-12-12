/**
 * The landing page's backdrop, fixed behind every section: three soft brand-coloured lights that drift slowly
 * (CSS) and travel across the page as you scroll (LandingMotion moves [data-bg-orb]), over a fine grain texture.
 * Pure decoration: hidden from assistive tech, never receives pointer events, and static with reduced motion.
 */
export function LandingBackground() {
  return (
    <div aria-hidden className="landing-bg">
      <div data-bg-orb="0" className="landing-orb-slot left-[-22vmax] top-[-26vmax]">
        <div className="landing-orb landing-orb-teal" />
      </div>
      <div data-bg-orb="1" className="landing-orb-slot right-[-26vmax] top-[18vh]">
        <div className="landing-orb landing-orb-sky" style={{ animationDelay: '-9s' }} />
      </div>
      <div data-bg-orb="2" className="landing-orb-slot bottom-[-30vmax] left-[22vw]">
        <div className="landing-orb landing-orb-mint" style={{ animationDelay: '-17s' }} />
      </div>
      <div className="landing-grain" />
    </div>
  );
}
