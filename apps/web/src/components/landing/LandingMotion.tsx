'use client';

import { useRef, type ReactNode } from 'react';
import {
  FINE_POINTER,
  inViewport,
  loadGsapExtras,
  MOTION_OK,
  useIdleGsap,
  type GsapExtras,
} from '@/lib/gsap';

/**
 * All landing-page scroll animation, driven by data attributes so sections stay server components:
 *   [data-split]        heading words rise in one by one the first time they scroll into view
 *   [data-reveal]       fades up, in batches
 *   [data-card]         tilts up into place; follows the pointer on desktop (+ .spotlight glow)
 *   [data-scrub-text]   words light up one by one, tied to scroll position
 *   [data-speed]        parallax (fraction of the scroll distance)
 *   [data-marquee]      skews with scroll speed
 *   [data-stack-card]   earlier cards shrink back as the next one stacks on top (md+)
 *   [data-footer-word]  the footer wordmark fills in from the left
 *   [data-bg-orb]       backdrop lights travel across the page with scroll (LandingBackground)
 * Also turns on smooth wheel scrolling (Lenis) on desktop.
 * GSAP loads when the browser is idle; until then (and with reduced motion) everything is simply visible.
 */
export function LandingMotion({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useIdleGsap<GsapExtras>(
    ref,
    ({ gsap, ScrollTrigger, SplitText }) => {
      const root = ref.current;
      if (!root) return;
      const q = <T extends Element = HTMLElement>(sel: string) => gsap.utils.toArray<T>(sel, root);
      const mm = gsap.matchMedia();
      const splits: { revert: () => void }[] = [];

      mm.add(MOTION_OK, () => {
        // Headings: words rise out of a mask, one after another.
        q('[data-split]').forEach((el) => {
          if (inViewport(el)) return;
          const split = SplitText.create(el, {
            type: 'words',
            mask: 'words',
            autoSplit: true,
            onSplit(self) {
              return gsap.from(self.words, {
                yPercent: 115,
                rotate: 4,
                duration: 0.9,
                ease: 'expo.out',
                stagger: 0.06,
                scrollTrigger: { trigger: el, start: 'top 85%', once: true },
              });
            },
          });
          splits.push(split);
        });

        // Fade-ups, batched so neighbours stagger together.
        const reveals = q('[data-reveal]').filter((el) => !inViewport(el));
        gsap.set(reveals, { autoAlpha: 0, y: 28 });
        ScrollTrigger.batch(reveals, {
          start: 'top 88%',
          once: true,
          onEnter: (els) =>
            gsap.to(els, { autoAlpha: 1, y: 0, duration: 0.8, ease: 'power3.out', stagger: 0.08 }),
        });

        // Cards: tip up from below, in a wave.
        const cards = q('[data-card]').filter((el) => !inViewport(el));
        gsap.set(cards, { autoAlpha: 0, y: 70, rotateX: -14, transformPerspective: 1000 });
        ScrollTrigger.batch(cards, {
          start: 'top 90%',
          once: true,
          onEnter: (els) =>
            gsap.to(els, {
              autoAlpha: 1,
              y: 0,
              rotateX: 0,
              duration: 1,
              ease: 'power3.out',
              stagger: 0.1,
            }),
        });

        // Statement: every word starts faint and lights up as you scroll through it.
        q('[data-scrub-text]').forEach((el) => {
          const split = SplitText.create(el, {
            type: 'words',
            autoSplit: true,
            onSplit(self) {
              return gsap.fromTo(
                self.words,
                { opacity: 0.14 },
                {
                  opacity: 1,
                  ease: 'none',
                  stagger: 0.1,
                  scrollTrigger: { trigger: el, start: 'top 80%', end: 'bottom 45%', scrub: 0.5 },
                },
              );
            },
          });
          splits.push(split);
        });

        // Parallax layers.
        q('[data-speed]').forEach((el) => {
          const speed = Number(el.dataset.speed) || 0;
          gsap.to(el, {
            y: () => -speed * window.innerHeight,
            ease: 'none',
            scrollTrigger: {
              trigger: el,
              start: 'clamp(top bottom)',
              end: 'clamp(bottom top)',
              scrub: true,
            },
          });
        });

        // Marquee leans into the scroll direction.
        q('[data-marquee]').forEach((el) => {
          const skew = gsap.quickTo(el, 'skewX', { duration: 0.5, ease: 'power3.out' });
          ScrollTrigger.create({
            trigger: el,
            start: 'top bottom',
            end: 'bottom top',
            onUpdate: (self) => skew(gsap.utils.clamp(-10, 10, self.getVelocity() / -250)),
            onLeave: () => skew(0),
            onLeaveBack: () => skew(0),
          });
        });

        // Footer wordmark fills in.
        q<SVGGElement>('[data-footer-fill]').forEach((el) => {
          gsap.fromTo(
            el,
            { clipPath: 'inset(0 100% 0 0)' },
            {
              clipPath: 'inset(0 0% 0 0)',
              ease: 'none',
              scrollTrigger: {
                trigger: el.ownerSVGElement ?? el,
                start: 'top bottom',
                end: 'bottom 85%',
                scrub: 0.6,
              },
            },
          );
        });
      });

      // Stacking role cards (they're only sticky from md up).
      mm.add(`${MOTION_OK} and (min-width: 768px)`, () => {
        const stack = q('[data-stack-card]');
        stack.forEach((card, i) => {
          const next = stack[i + 1];
          const inner = card.firstElementChild;
          if (!next || !inner) return;
          gsap.to(inner, {
            scale: 0.92 + i * 0.015,
            filter: 'brightness(0.82)',
            ease: 'none',
            transformOrigin: 'center top',
            scrollTrigger: { trigger: next, start: 'top bottom', end: 'top 30%', scrub: true },
          });
        });
      });

      // Desktop pointer: cards tilt toward the cursor; .spotlight glow follows it.
      mm.add(FINE_POINTER, () => {
        const offs: (() => void)[] = [];
        q('[data-card]').forEach((card) => {
          const rx = gsap.quickTo(card, 'rotateX', { duration: 0.6, ease: 'power3.out' });
          const ry = gsap.quickTo(card, 'rotateY', { duration: 0.6, ease: 'power3.out' });
          gsap.set(card, { transformPerspective: 1000 });
          const move = (e: PointerEvent) => {
            const r = card.getBoundingClientRect();
            const px = (e.clientX - r.left) / r.width;
            const py = (e.clientY - r.top) / r.height;
            card.style.setProperty('--mx', `${px * 100}%`);
            card.style.setProperty('--my', `${py * 100}%`);
            rx((0.5 - py) * 6);
            ry((px - 0.5) * 8);
          };
          const leave = () => {
            rx(0);
            ry(0);
          };
          card.addEventListener('pointermove', move);
          card.addEventListener('pointerleave', leave);
          offs.push(() => {
            card.removeEventListener('pointermove', move);
            card.removeEventListener('pointerleave', leave);
          });
        });
        return () => offs.forEach((off) => off());
      });

      // Backdrop lights travel across the page as you scroll, each on its own route (LandingBackground).
      mm.add(MOTION_OK, () => {
        const routes = [
          { x: 0.42, y: 0.55 },
          { x: -0.5, y: 0.25 },
          { x: 0.3, y: -0.6 },
        ];
        q('[data-bg-orb]').forEach((orb) => {
          const r = routes[Number(orb.dataset.bgOrb)] ?? routes[0]!;
          gsap.to(orb, {
            x: () => r.x * window.innerWidth,
            y: () => r.y * window.innerHeight,
            ease: 'none',
            scrollTrigger: {
              trigger: root,
              start: 'top top',
              end: 'bottom bottom',
              scrub: 1.5,
              invalidateOnRefresh: true,
            },
          });
        });
      });

      // Smooth wheel scrolling (Lenis) for mouse/trackpad users who allow motion. Touch keeps native scrolling.
      // Lenis drives the same native scroll position, so sticky elements and ScrollTrigger keep working.
      let lenis: import('lenis').default | null = null;
      let disposed = false;
      const tick = (time: number) => lenis?.raf(time * 1000);
      mm.add(`${MOTION_OK} and ${FINE_POINTER}`, () => {
        void import('lenis').then(({ default: Lenis }) => {
          if (disposed) return;
          lenis = new Lenis({
            lerp: 0.09,
            wheelMultiplier: 0.9,
            anchors: { offset: -16 },
            autoRaf: false,
          });
          lenis.on('scroll', ScrollTrigger.update);
          gsap.ticker.add(tick);
          gsap.ticker.lagSmoothing(0);
        });
        return () => {
          gsap.ticker.remove(tick);
          gsap.ticker.lagSmoothing(500, 33);
          lenis?.destroy();
          lenis = null;
        };
      });

      // Fonts and lazy images change heights; re-measure once things settle.
      const refresh = () => ScrollTrigger.refresh();
      window.addEventListener('load', refresh);
      void document.fonts?.ready.then(refresh);

      return () => {
        disposed = true;
        window.removeEventListener('load', refresh);
        splits.forEach((s) => s.revert());
        mm.revert();
      };
    },
    [],
    loadGsapExtras,
  );

  return <div ref={ref}>{children}</div>;
}
