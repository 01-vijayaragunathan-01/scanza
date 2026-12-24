import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { Logo } from '@/components/brand/Logo';
import { LandingBackground } from '@/components/landing/LandingBackground';
import { ScanzaaTheme } from '@/components/brand/ScanzaaTheme';
import { ThemeToggle } from '@/components/brand/ThemeToggle';
import { publicEnv } from '@/lib/env';
import { getStaffSite } from '@/lib/server-session';

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Centred card pages on the app host: login, session refresh, password change, restaurant picker, account. */
/**
 * On a restaurant's own host (its staff sign in there) the restaurant's name and logo replace the Scanzaa logo.
 */
export default async function AuthLayout({ children }: { children: ReactNode }) {
  const site = await getStaffSite();
  return (
    <div className="relative isolate flex min-h-dvh flex-col items-center overflow-hidden px-4 py-10 sm:py-16">
      <ScanzaaTheme />
      <LandingBackground />
      <div aria-hidden className="hero-grid pointer-events-none absolute inset-0 -z-10" />
      <ThemeToggle className="absolute right-4 top-4 sm:right-6 sm:top-6" />
      {site ? (
        <Link
          href="/"
          className="mb-8 flex items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-600"
        >
          {site.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- the restaurant's own upload
            <img src={site.logoUrl} alt="" className="size-12 rounded-xl object-cover" />
          ) : (
            <span
              aria-hidden
              className="grid size-12 place-items-center rounded-xl bg-brand-100 font-heading text-2xl text-brand-900"
            >
              {site.name.trim().charAt(0).toUpperCase()}
            </span>
          )}
          <span className="font-heading text-3xl text-ink">{site.name}</span>
        </Link>
      ) : (
        <a
          href={publicEnv.siteUrl}
          aria-label="Scanzaa home"
          className="mb-8 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-600"
        >
          <Logo />
        </a>
      )}
      <main id="main" className="w-full max-w-md">
        {children}
      </main>
      <p className="mt-10 text-center text-xs text-muted">
        {site
          ? `Staff only. Trouble signing in? Ask the owner of ${site.name}. Powered by Scanzaa.`
          : `© ${new Date().getFullYear()} Scanzaa. For the Scanzaa team. Restaurant staff sign in on their restaurant’s website.`}
      </p>
    </div>
  );
}
