'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X } from 'lucide-react';
import type { SiteContent } from '@scanzaa/shared';
import { cn } from '@/lib/cn';

export type NavLink = { label: string; anchor?: string; href?: string };

/** Put on the <main> right after the navbar: slides the page up under a transparent bar. */
export const UNDER_NAVBAR =
  'peer-data-[overlay=bar]:-mt-16 @3xl:peer-data-[overlay=bar]:-mt-20 peer-data-[overlay=centered]:-mt-16 @3xl:peer-data-[overlay=centered]:-mt-32';

/**
 * Website navbar. `transparent` floats over a photo hero on the home page (white text) and turns solid once the
 * page scrolls; `centered` puts the name in the middle with links below on wide screens. Phones get a menu
 * button. The <main> after it pulls up under a transparent bar with the UNDER_NAVBAR classes.
 */
export function SiteNavbar({
  name,
  logoUrl,
  navbar,
  links,
  photoHero,
  actions,
  home,
  ctaHref = '/menu',
  className,
}: {
  name: string;
  logoUrl?: string | null;
  navbar: SiteContent['navbar'];
  links: NavLink[];
  /** The home hero is a full photo (only then can the bar be transparent). */
  photoHero: boolean;
  actions?: ReactNode;
  /** Force "on the home page" (editor preview); otherwise read from the URL. */
  home?: boolean;
  ctaHref?: string;
  className?: string;
}) {
  const pathname = usePathname();
  const onHome = home ?? pathname === '/';
  const overlayWanted = navbar.variant === 'transparent' && photoHero && onHome;
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);
  // One site navbar per page, so a fixed id is enough. useId() here could differ between the server render and the
  // browser's (a hydration warning on aria-controls), depending on what Next wraps around the layout.
  const panelId = 'site-nav-panel';

  useEffect(() => {
    const el = sentinel.current;
    if (!el || !overlayWanted) return;
    const io = new IntersectionObserver(([e]) => setScrolled(!e?.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, [overlayWanted]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const clear = overlayWanted && !scrolled && !open;
  const hrefOf = (l: NavLink) => l.href ?? (onHome ? `#${l.anchor}` : `/#${l.anchor}`);
  const shownLinks = navbar.showLinks ? links : [];

  const brand = (
    <Link
      href="/"
      className="flex min-w-0 items-center gap-3 rounded-(--t-card-radius) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
    >
      {logoUrl ? (
        <Image
          src={logoUrl}
          alt=""
          width={44}
          height={44}
          unoptimized
          className="size-10 rounded-(--t-card-radius) object-cover @3xl:size-11"
        />
      ) : (
        <span
          aria-hidden
          className="grid size-10 place-items-center rounded-(--t-card-radius) bg-(--t-primary) font-(family-name:--t-font-heading) text-lg font-bold text-(--t-on-primary) @3xl:size-11"
        >
          {name.trim().charAt(0).toUpperCase() || 'R'}
        </span>
      )}
      <span className="truncate font-(family-name:--t-font-heading) text-xl font-semibold @3xl:text-2xl">
        {name}
      </span>
    </Link>
  );

  const linkList = (
    <ul className="flex items-center gap-7">
      {shownLinks.map((l) => (
        <li key={l.label}>
          <a
            href={hrefOf(l)}
            className="relative py-2 text-sm font-medium tracking-wide after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:origin-left after:scale-x-0 after:bg-current after:transition-transform hover:after:scale-x-100 motion-reduce:after:transition-none"
          >
            {l.label}
          </a>
        </li>
      ))}
    </ul>
  );
  const cta = navbar.ctaLabel ? (
    // .t-btn sets display itself, so the wrapper does the hiding on phones.
    <span className="hidden @3xl:contents">
      <Link href={ctaHref} className="t-btn btn-shine h-10 px-5 text-sm">
        {navbar.ctaLabel}
      </Link>
    </span>
  ) : null;
  const menuButton = (shownLinks.length > 0 || cta) && (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={panelId}
      onClick={() => setOpen((o) => !o)}
      className="grid size-10 place-items-center rounded-(--t-card-radius) focus-visible:outline-2 focus-visible:outline-current @3xl:hidden"
    >
      {open ? <X className="size-6" aria-hidden /> : <Menu className="size-6" aria-hidden />}
      <span className="sr-only">{open ? 'Close menu' : 'Open menu'}</span>
    </button>
  );

  return (
    <>
      <div
        ref={sentinel}
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-24"
      />
      <header
        data-overlay={overlayWanted ? (navbar.variant === 'centered' ? 'centered' : 'bar') : 'none'}
        className={cn(
          'peer sticky top-0 z-30 transition-colors duration-300 motion-reduce:transition-none',
          clear
            ? 'bg-transparent text-white [text-shadow:0_1px_8px_rgb(0_0_0/0.35)]'
            : 'border-b border-(--t-line) bg-(--t-bg)/95 text-(--t-text) shadow-sm backdrop-blur',
          className,
        )}
      >
        {navbar.variant === 'centered' ? (
          <div className="mx-auto max-w-6xl px-5 @3xl:px-8">
            <div className="grid h-16 grid-cols-[1fr_auto_1fr] items-center gap-3 @3xl:h-20">
              <div className="flex items-center">{menuButton}</div>
              <div className="flex min-w-0 justify-center">{brand}</div>
              <div className="flex items-center justify-end gap-2">
                {actions}
                {cta}
              </div>
            </div>
            {shownLinks.length > 0 && (
              <nav aria-label="Site" className="hidden justify-center pb-3 @3xl:flex">
                {linkList}
              </nav>
            )}
          </div>
        ) : (
          <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-5 @3xl:h-20 @3xl:px-8">
            <div className="min-w-0 flex-1">{brand}</div>
            {shownLinks.length > 0 && (
              <nav aria-label="Site" className="hidden @3xl:block">
                {linkList}
              </nav>
            )}
            <div className="flex items-center gap-2">
              {actions}
              {cta}
              {menuButton}
            </div>
          </div>
        )}

        {open && (
          <div
            id={panelId}
            className="border-t border-(--t-line) bg-(--t-bg) text-(--t-text) [text-shadow:none] @3xl:hidden"
          >
            <nav aria-label="Site" className="mx-auto max-w-6xl px-5 py-3">
              <ul className="flex flex-col">
                {shownLinks.map((l) => (
                  <li key={l.label}>
                    <a
                      href={hrefOf(l)}
                      onClick={() => setOpen(false)}
                      className="block border-b border-(--t-line) py-3 font-medium"
                    >
                      {l.label}
                    </a>
                  </li>
                ))}
              </ul>
              {navbar.ctaLabel && (
                <Link
                  href={ctaHref}
                  onClick={() => setOpen(false)}
                  className="t-btn btn-shine mt-4 mb-2 h-12 w-full text-base"
                >
                  {navbar.ctaLabel}
                </Link>
              )}
            </nav>
          </div>
        )}
      </header>
    </>
  );
}
