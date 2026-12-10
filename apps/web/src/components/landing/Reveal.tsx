'use client';

import { useRef, type ElementType, type ReactNode } from 'react';
import { inViewport, MOTION_OK, useIdleGsap } from '@/lib/gsap';

/**
 * Fades its `[data-reveal]` descendants up, staggered, the first time the block scrolls into view.
 * Content is fully visible without JS, before GSAP loads, and under prefers-reduced-motion.
 */
export function Reveal({
  children,
  className,
  as: Tag = 'div',
  stagger = 0.08,
}: {
  children: ReactNode;
  className?: string;
  as?: ElementType;
  stagger?: number;
}) {
  const ref = useRef<HTMLElement>(null);
  useIdleGsap(ref, ({ gsap }) => {
    const el = ref.current;
    if (!el || inViewport(el)) return; // already seen: don't hide it again
    const mm = gsap.matchMedia();
    mm.add(MOTION_OK, () => {
      const items = gsap.utils.toArray<HTMLElement>('[data-reveal]', el);
      if (items.length === 0) return;
      gsap.from(items, {
        y: 28,
        autoAlpha: 0,
        duration: 0.7,
        ease: 'power3.out',
        stagger,
        scrollTrigger: { trigger: el, start: 'top 82%', once: true },
      });
    });
    return () => mm.revert();
  });
  return (
    <Tag ref={ref} className={className}>
      {children}
    </Tag>
  );
}
