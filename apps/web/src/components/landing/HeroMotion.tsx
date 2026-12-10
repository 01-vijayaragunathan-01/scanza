'use client';

import { useRef, type ReactNode } from 'react';
import { FINE_POINTER, MOTION_OK, useIdleGsap } from '@/lib/gsap';

/**
 * All hero motion, scoped to this wrapper, started once the page is idle (GSAP loads lazily):
 * - [data-float]: endless yoyo drift + slight rotation (inner element), each with its own duration/delay.
 * - [data-depth]: mouse parallax on desktop only (outer element; depth = how far it moves).
 * - [data-ticket]: the kitchen ticket "arrives" (the page's one orchestrated moment).
 * Nothing moves under prefers-reduced-motion.
 */
export function HeroMotion({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useIdleGsap(ref, ({ gsap }) => {
    const mm = gsap.matchMedia();

    mm.add(MOTION_OK, () => {
      gsap.utils.toArray<HTMLElement>('[data-float]').forEach((el, i) => {
        gsap.fromTo(
          el,
          { y: -8, rotation: i % 2 ? -4 : 3 },
          {
            y: 10 + (i % 3) * 4,
            rotation: i % 2 ? 4 : -3,
            duration: 3.2 + ((i * 0.7) % 2.4),
            delay: (i * 0.35) % 1.4,
            ease: 'sine.inOut',
            repeat: -1,
            yoyo: true,
          },
        );
      });
      gsap.from('[data-ticket]', {
        x: -40,
        y: 20,
        autoAlpha: 0,
        scale: 0.92,
        duration: 0.8,
        ease: 'back.out(1.6)',
      });
    });

    mm.add(FINE_POINTER, () => {
      const layers = gsap.utils.toArray<HTMLElement>('[data-depth]').map((el) => ({
        depth: Number(el.dataset.depth ?? 1),
        x: gsap.quickTo(el, 'x', { duration: 0.9, ease: 'power3.out' }),
        y: gsap.quickTo(el, 'y', { duration: 0.9, ease: 'power3.out' }),
      }));
      const onMove = (e: PointerEvent) => {
        const nx = e.clientX / window.innerWidth - 0.5;
        const ny = e.clientY / window.innerHeight - 0.5;
        for (const l of layers) {
          l.x(nx * 36 * l.depth);
          l.y(ny * 28 * l.depth);
        }
      };
      window.addEventListener('pointermove', onMove, { passive: true });
      return () => window.removeEventListener('pointermove', onMove);
    });

    return () => mm.revert();
  });

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
