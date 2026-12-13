'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

/**
 * Thin loading bar across the top of the page while you switch pages (like Reddit / YouTube). It starts the
 * moment you click an internal link (or go back/forward, or code calls `startTopLoader()`), creeps towards 90 %
 * while the next page loads, then completes and fades out when the URL changes. Mounted in the Scanzaa layouts,
 * never on restaurant sites. Decorative for screen readers (the pages announce themselves).
 */

const listeners = new Set<() => void>();

/** Start the bar for a navigation the user didn't click a link for (e.g. router.replace after login). */
export function startTopLoader() {
  listeners.forEach((fn) => fn());
}

type Phase = 'idle' | 'loading' | 'done';

export function TopLoader() {
  const pathname = usePathname();
  const search = useSearchParams()?.toString() ?? '';
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState(0);
  const trickle = useRef<ReturnType<typeof setInterval> | null>(null);
  const safety = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hide = useRef<ReturnType<typeof setTimeout> | null>(null);
  const first = useRef(true);

  const stopTimers = () => {
    if (trickle.current) clearInterval(trickle.current);
    if (safety.current) clearTimeout(safety.current);
    if (hide.current) clearTimeout(hide.current);
    trickle.current = safety.current = hide.current = null;
  };

  const finish = () => {
    stopTimers();
    setProgress(1);
    setPhase('done');
    hide.current = setTimeout(() => {
      setPhase('idle');
      setProgress(0);
    }, 400);
  };

  const start = () => {
    stopTimers();
    setPhase('loading');
    setProgress(0.08);
    // Fast at first, then slower and slower, never quite reaching the end until the page arrives.
    trickle.current = setInterval(() => {
      setProgress((p) => Math.min(0.92, p + (0.92 - p) * 0.12));
    }, 180);
    safety.current = setTimeout(finish, 20_000); // never stuck on screen
  };

  // Clicks on internal links.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
        return;
      const a = (e.target as Element | null)?.closest?.('a');
      if (!a || !a.href || a.target === '_blank' || a.hasAttribute('download')) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname && url.search === location.search) return; // same page / #hash
      start();
    };
    const onPop = () => start();
    const onManual = () => start();
    document.addEventListener('click', onClick, true);
    window.addEventListener('popstate', onPop);
    listeners.add(onManual);
    return () => {
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('popstate', onPop);
      listeners.delete(onManual);
      stopTimers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- start/stop only touch refs and setters
  }, []);

  // The new page has arrived.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    finish();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs on URL change only
  }, [pathname, search]);

  if (phase === 'idle') return null;
  return (
    <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px]">
      <div
        className="top-loader h-full origin-left bg-brand-500"
        style={{
          transform: `scaleX(${progress})`,
          opacity: phase === 'done' ? 0 : 1,
          transition:
            phase === 'done'
              ? 'transform 200ms ease-out, opacity 300ms ease 150ms'
              : 'transform 180ms linear',
        }}
      />
    </div>
  );
}
