'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, LayoutDashboard, LogOut, Menu as MenuIcon, UserRound, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Menu } from '@/components/ui/Menu';
import { cn } from '@/lib/cn';
import { publicEnv } from '@/lib/env';
import { loadGsap, MOTION_OK, whenIdle } from '@/lib/gsap';
import { Logo } from '@/components/brand/Logo';
import { ThemeToggle } from '@/components/brand/ThemeToggle';
import { homeHref, linksFor, roleLabel, useLandingUser } from './useLandingUser';

/** Inline links before the rest go into "More" (desktop). */
const INLINE_LINKS = 4;

/**
 * Sticky navbar: transparent over the hero, blurred once scrolled; GSAP slide-in drawer on mobile.
 * Signed out: Log in, theme switch, Get a demo. Signed in: the pages this user's roles can open (same RBAC
 * rules as the dashboard sidebar) and an account menu.
 */
export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const tl = useRef<gsap.core.Timeline | null>(null);
  const gsapCtx = useRef<gsap.Context | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  /** Build the drawer timeline once (GSAP is loaded lazily: on idle, or on the first tap). */
  const ensureTimeline = useCallback(async () => {
    if (tl.current) return tl.current;
    const { gsap } = await loadGsap();
    if (tl.current) return tl.current;
    gsapCtx.current = gsap.context(() => {
      const mm = gsap.matchMedia();
      mm.add({ motion: MOTION_OK, reduce: '(prefers-reduced-motion: reduce)' }, (ctx) => {
        // Reduced motion: same states, near-instant (a zero-length timeline doesn't play/reverse reliably).
        const d = ctx.conditions?.motion ? 1 : 0.001;
        tl.current = gsap
          .timeline({
            paused: true,
            // Fires only when the drawer has finished opening (not on reverse): the links are visible by then.
            onComplete: () => panelRef.current?.querySelector<HTMLElement>('a, button')?.focus(),
          })
          .fromTo(overlayRef.current, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.25 * d })
          .fromTo(
            panelRef.current,
            { xPercent: 100, autoAlpha: 0 },
            { xPercent: 0, autoAlpha: 1, duration: 0.4 * d, ease: 'power3.out' },
            0,
          )
          .from(
            gsap.utils.toArray<HTMLElement>('[data-drawer-item]', panelRef.current),
            { x: 24, autoAlpha: 0, stagger: 0.05 * d, duration: 0.3 * d, ease: 'power2.out' },
            0.15 * d,
          );
      });
    });
    return tl.current;
  }, []);

  useEffect(() => {
    const cancel = whenIdle(() => void ensureTimeline(), 4000);
    return () => {
      cancel();
      gsapCtx.current?.revert();
      gsapCtx.current = null;
      tl.current = null;
    };
  }, [ensureTimeline]);

  useEffect(() => {
    if (open) {
      document.documentElement.style.overflow = 'hidden';
      void ensureTimeline().then((t) => {
        if (t && !t.reversed() && t.progress() === 1) return;
        t?.timeScale(1).play();
      });
    } else {
      document.documentElement.style.overflow = '';
      tl.current?.timeScale(1.6).reverse(); // nothing to close before the drawer was ever built
    }
  }, [open, ensureTimeline]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        toggleRef.current?.focus();
      }
    };
    const onResize = () => window.innerWidth >= 1024 && setOpen(false);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
    };
  }, [open]);

  const close = () => setOpen(false);
  const loginHref = `${publicEnv.appUrl}/login`;
  const { user, logout } = useLandingUser();
  const links = user ? linksFor(user) : [];
  const inline = links.slice(0, INLINE_LINKS);
  const more = links.slice(INLINE_LINKS);

  return (
    <>
      <header
        className={cn(
          'sticky top-0 z-40 transition-[background-color,box-shadow,backdrop-filter] duration-300',
          scrolled
            ? 'bg-background/75 shadow-[0_1px_0_0_var(--color-line)] backdrop-blur-xl'
            : 'bg-transparent',
        )}
      >
        <nav
          aria-label="Main"
          className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8"
        >
          <Link href="/" aria-label="Scanzaa home" className="rounded-lg">
            <Logo />
          </Link>

          {user && links.length > 0 && (
            <ul className="hidden items-center gap-1 lg:flex">
              {inline.map((l) => (
                <li key={l.key}>
                  <a
                    href={l.href}
                    className="rounded-full px-3.5 py-2 text-sm font-medium text-muted transition-colors hover:bg-surface hover:text-ink"
                  >
                    {l.label}
                  </a>
                </li>
              ))}
              {more.length > 0 && (
                <li>
                  <Menu
                    label="More pages"
                    trigger={
                      <>
                        More <ChevronDown aria-hidden className="size-4" />
                      </>
                    }
                    triggerProps={{ variant: 'ghost', className: 'rounded-full text-muted' }}
                    items={more.map((l) => ({
                      label: l.label,
                      href: l.href,
                      icon: <l.icon aria-hidden />,
                    }))}
                  />
                </li>
              )}
            </ul>
          )}

          <div className="hidden items-center gap-2 lg:flex">
            <ThemeToggle />
            {user ? (
              <Menu
                label="Account menu"
                align="end"
                trigger={
                  <>
                    <span className="grid size-7 place-items-center rounded-full bg-brand-500 text-xs font-bold text-brand-950">
                      {user.name.trim().charAt(0).toUpperCase() || '?'}
                    </span>
                    <span className="max-w-32 truncate">{user.name.split(' ')[0]}</span>
                    <ChevronDown aria-hidden className="size-4" />
                  </>
                }
                triggerProps={{ variant: 'ghost', className: 'rounded-full' }}
                header={
                  <div className="px-3 py-2">
                    <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
                    <p className="truncate text-xs text-muted">{roleLabel(user)}</p>
                  </div>
                }
                items={[
                  {
                    label: 'Dashboard',
                    href: homeHref(user),
                    icon: <LayoutDashboard aria-hidden />,
                  },
                  {
                    label: 'Account',
                    href: `${publicEnv.appUrl}/account`,
                    icon: <UserRound aria-hidden />,
                  },
                  {
                    label: 'Log out',
                    onSelect: () => void logout(),
                    icon: <LogOut aria-hidden />,
                    danger: true,
                  },
                ]}
              />
            ) : (
              user === null && (
                <>
                  <Button asChild variant="ghost">
                    <a href={loginHref}>Log in</a>
                  </Button>
                  <Button asChild className="rounded-full">
                    <a href="#demo">Get a demo</a>
                  </Button>
                </>
              )
            )}
          </div>

          <div className="flex items-center gap-2 lg:hidden">
            <ThemeToggle />
            <Button
              ref={toggleRef}
              variant="ghost"
              size="icon"
              aria-label={open ? 'Close menu' : 'Open menu'}
              aria-expanded={open}
              aria-controls="mobile-menu"
              onClick={() => setOpen((v) => !v)}
            >
              {open ? <X /> : <MenuIcon />}
            </Button>
          </div>
        </nav>
      </header>

      {/* Mobile drawer: a sibling of <header>, because the scrolled header's backdrop-filter would
          otherwise become the containing block of these fixed elements. Hidden until the timeline shows it. */}
      <div
        ref={overlayRef}
        onClick={close}
        aria-hidden
        className="invisible fixed inset-0 top-16 z-40 bg-black/50 lg:hidden"
      />
      <div
        ref={panelRef}
        id="mobile-menu"
        inert={!open}
        className="invisible fixed bottom-0 right-0 top-16 z-50 flex w-full max-w-xs flex-col gap-1 overflow-y-auto border-l border-line bg-background px-4 py-6 lg:hidden"
      >
        {user ? (
          <>
            <div data-drawer-item className="mb-3 border-b border-line px-3 pb-4">
              <p className="truncate font-semibold text-ink">{user.name}</p>
              <p className="truncate text-sm text-muted">{roleLabel(user)}</p>
            </div>
            {links.map((l) => (
              <a
                key={l.key}
                href={l.href}
                data-drawer-item
                className="flex items-center gap-3 rounded-lg px-3 py-3 text-base font-medium text-ink hover:bg-surface"
              >
                <l.icon aria-hidden className="size-5 text-muted" />
                {l.label}
              </a>
            ))}
            <div className="mt-6 flex flex-col gap-3" data-drawer-item>
              <Button asChild variant="outline" size="lg">
                <a href={homeHref(user)}>Dashboard</a>
              </Button>
              <Button
                variant="ghost"
                size="lg"
                onClick={() => {
                  close();
                  void logout();
                }}
              >
                Log out
              </Button>
            </div>
          </>
        ) : (
          <div className="flex flex-col gap-3" data-drawer-item>
            <Button asChild variant="outline" size="lg">
              <a href={loginHref}>Log in</a>
            </Button>
            <Button asChild size="lg">
              <a href="#demo" onClick={close}>
                Get a demo
              </a>
            </Button>
          </div>
        )}
      </div>
    </>
  );
}
