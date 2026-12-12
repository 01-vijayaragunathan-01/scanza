'use client';

import { useEffect, type DependencyList, type RefObject } from 'react';

/**
 * GSAP is loaded lazily, once the page is idle, so it never blocks first paint or first input
 * (Lighthouse mobile target, SCANZAA Prompt 13). Content is fully visible until then.
 */
type GsapModule = typeof import('gsap');
type ScrollTriggerModule = typeof import('gsap/ScrollTrigger');
export type GsapLib = {
  gsap: GsapModule['gsap'];
  ScrollTrigger: ScrollTriggerModule['ScrollTrigger'];
};

/** Wrap every animation in gsap.matchMedia().add(MOTION_OK, …): reduced-motion users get none (SCANZAA Rule 22). */
export const MOTION_OK = '(prefers-reduced-motion: no-preference)';
/** Desktop with a real mouse: for parallax. */
export const FINE_POINTER =
  '(prefers-reduced-motion: no-preference) and (pointer: fine) and (min-width: 1024px)';

let loading: Promise<GsapLib> | null = null;

export function loadGsap(): Promise<GsapLib> {
  loading ??= Promise.all([import('gsap'), import('gsap/ScrollTrigger')]).then(([g, st]) => {
    g.gsap.registerPlugin(st.ScrollTrigger);
    return { gsap: g.gsap, ScrollTrigger: st.ScrollTrigger };
  });
  return loading;
}

/** Run `cb` when the browser is idle (or after `timeout` ms). Returns a cancel function. */
export function whenIdle(cb: () => void, timeout = 2000): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(cb, { timeout });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(cb, 300);
  return () => window.clearTimeout(id);
}

/**
 * Like useGSAP, but deferred: on idle, loads GSAP and runs `setup` inside a gsap.context scoped to
 * `scope` (selector strings only match inside it). Everything it creates is reverted on unmount.
 */
export function useIdleGsap<L extends GsapLib = GsapLib>(
  scope: RefObject<HTMLElement | null>,
  setup: (lib: L) => void | (() => void),
  deps: DependencyList = [],
  /** loadGsapExtras for SplitText / MotionPath. */
  loader: () => Promise<L> = loadGsap as () => Promise<L>,
) {
  useEffect(() => {
    let cancelled = false;
    let revert: (() => void) | undefined;
    const cancelIdle = whenIdle(() => {
      void loader().then((lib) => {
        if (cancelled || !scope.current) return;
        let cleanup: void | (() => void);
        const ctx = lib.gsap.context(() => {
          cleanup = setup(lib);
        }, scope.current);
        revert = () => {
          cleanup?.();
          ctx.revert();
        };
      });
    });
    return () => {
      cancelled = true;
      cancelIdle();
      revert?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- callers pass their own deps
  }, deps);
}

/** Is the element already (partly) on screen? Such content is left alone instead of hidden and re-shown. */
export function inViewport(el: Element) {
  const r = el.getBoundingClientRect();
  return r.top < window.innerHeight && r.bottom > 0;
}

type SplitTextModule = typeof import('gsap/SplitText');
type MotionPathModule = typeof import('gsap/MotionPathPlugin');
export type GsapExtras = GsapLib & {
  SplitText: SplitTextModule['SplitText'];
  MotionPathPlugin: MotionPathModule['MotionPathPlugin'];
};

let loadingExtras: Promise<GsapExtras> | null = null;

/** GSAP + ScrollTrigger + SplitText + MotionPath (landing page only; loaded lazily like loadGsap). */
export function loadGsapExtras(): Promise<GsapExtras> {
  loadingExtras ??= Promise.all([
    loadGsap(),
    import('gsap/SplitText'),
    import('gsap/MotionPathPlugin'),
  ]).then(([lib, split, motion]) => {
    lib.gsap.registerPlugin(split.SplitText, motion.MotionPathPlugin);
    return { ...lib, SplitText: split.SplitText, MotionPathPlugin: motion.MotionPathPlugin };
  });
  return loadingExtras;
}
