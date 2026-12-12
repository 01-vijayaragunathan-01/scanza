import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Logo } from '@/components/brand/Logo';
import { LandingBackground } from '@/components/landing/LandingBackground';
import { ScanzaaTheme } from '@/components/brand/ScanzaaTheme';
import { ThemeToggle } from '@/components/brand/ThemeToggle';
import { publicEnv } from '@/lib/env';

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Centred card pages on the app host: login, session refresh, password change, restaurant picker, account. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative isolate flex min-h-dvh flex-col items-center overflow-hidden px-4 py-10 sm:py-16">
      <ScanzaaTheme />
      <LandingBackground />
      <div aria-hidden className="hero-grid pointer-events-none absolute inset-0 -z-10" />
      <ThemeToggle className="absolute right-4 top-4 sm:right-6 sm:top-6" />
      <a
        href={publicEnv.siteUrl}
        aria-label="Scanzaa home"
        className="mb-8 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-600"
      >
        <Logo />
      </a>
      <main id="main" className="w-full max-w-md">
        {children}
      </main>
      <p className="mt-10 text-center text-xs text-muted">
        © {new Date().getFullYear()} Scanzaa. Trouble signing in? Ask your restaurant owner or
        Scanzaa support.
      </p>
    </div>
  );
}
