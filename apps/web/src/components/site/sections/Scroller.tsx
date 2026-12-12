'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Horizontal snap row (swipe on phones) with previous / next buttons and no scrollbar. Children are <li>s.
 * `full` = one item per view (quote reviews).
 */
export function Scroller({
  label,
  full,
  className,
  children,
}: {
  label: string;
  full?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    setEdges({
      start: el.scrollLeft <= 4,
      end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4,
    });
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    el.addEventListener('scroll', measure, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener('scroll', measure);
    };
  }, [measure]);

  const go = (dir: 1 | -1) => {
    const el = ref.current;
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({
      left: dir * el.clientWidth * (full ? 1 : 0.85),
      behavior: reduce ? 'auto' : 'smooth',
    });
  };

  const btn =
    'grid size-11 place-items-center rounded-full border border-(--t-line) bg-(--t-bg) text-(--t-text) shadow-sm transition-opacity hover:bg-(--t-primary-soft) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--t-primary) disabled:opacity-30 motion-reduce:transition-none';
  const scrollable = !(edges.start && edges.end);

  return (
    <div role="region" aria-roledescription="carousel" aria-label={label}>
      <ul
        ref={ref}
        className={cn(
          '-mx-5 flex snap-x snap-mandatory overflow-x-auto px-5 pb-2 [scrollbar-width:none] @3xl:-mx-8 @3xl:px-8 [&::-webkit-scrollbar]:hidden',
          full ? 'gap-0' : 'gap-4',
          className,
        )}
      >
        {children}
      </ul>
      {scrollable && (
        <div className={cn('mt-6 flex gap-3', full ? 'justify-center' : 'justify-end')}>
          <button
            type="button"
            className={btn}
            onClick={() => go(-1)}
            disabled={edges.start}
            aria-label="Previous"
          >
            <ChevronLeft className="size-5" aria-hidden />
          </button>
          <button
            type="button"
            className={btn}
            onClick={() => go(1)}
            disabled={edges.end}
            aria-label="Next"
          >
            <ChevronRight className="size-5" aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}
