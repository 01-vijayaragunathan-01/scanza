'use client';

import { Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';
import { currentTheme, THEME_KEY, type Theme } from './theme';

type ViewTransitionDoc = Document & {
  startViewTransition?: (cb: () => void) => { ready: Promise<void> };
};

/**
 * Light/dark switch. With View Transitions (and motion allowed) the new theme spreads out from the button
 * in a circle; otherwise it switches instantly. Follows the system setting until the visitor picks one.
 */
export function ThemeToggle({ className }: { className?: string }) {
  const [theme, setTheme] = useState<Theme | null>(null);

  useEffect(() => {
    setTheme(currentTheme());
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onSystem = () => {
      if (localStorage.getItem(THEME_KEY)) return; // the visitor's own choice wins
      const next: Theme = mq.matches ? 'dark' : 'light';
      document.documentElement.dataset.theme = next;
      setTheme(next);
    };
    mq.addEventListener('change', onSystem);
    return () => mq.removeEventListener('change', onSystem);
  }, []);

  const toggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    const next: Theme = currentTheme() === 'dark' ? 'light' : 'dark';
    const apply = () => {
      document.documentElement.dataset.theme = next;
      setTheme(next);
    };
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // private mode: the switch still works for this visit
    }
    const doc = document as ViewTransitionDoc;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!doc.startViewTransition || reduce) {
      apply();
      return;
    }
    const x = e.clientX || window.innerWidth - 40;
    const y = e.clientY || 32;
    const r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
    const vt = doc.startViewTransition(apply);
    void vt.ready.then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        {
          duration: 550,
          easing: 'cubic-bezier(.4,0,.2,1)',
          pseudoElement: '::view-transition-new(root)',
        },
      );
    });
  };

  const dark = theme === 'dark';
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
      aria-pressed={theme === null ? undefined : dark}
      className={cn(
        'relative inline-flex size-10 items-center justify-center overflow-hidden rounded-full border border-line',
        'bg-background/60 text-ink transition-colors hover:border-brand-500 hover:text-brand-700 dark:hover:text-brand-400',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 dark:focus-visible:outline-brand-400',
        className,
      )}
    >
      <Sun
        aria-hidden
        className="absolute size-[18px] transition-all duration-500 motion-reduce:transition-none dark:-translate-y-8 dark:rotate-90 dark:opacity-0"
      />
      <Moon
        aria-hidden
        className="absolute size-[18px] translate-y-8 -rotate-90 opacity-0 transition-all duration-500 motion-reduce:transition-none dark:translate-y-0 dark:rotate-0 dark:opacity-100"
      />
    </button>
  );
}
