import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Logo } from '@/components/brand/Logo';
import { publicEnv } from '@/lib/env';

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Centred card pages on the app host: login, session refresh, password change, restaurant picker, account. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative isolate flex min-h-dvh flex-col items-center overflow-hidden bg-white px-4 py-10 sm:py-16">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 left-1/2 -z-10 size-[44rem] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,var(--color-brand-100),transparent)]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-48 -right-40 -z-10 size-[36rem] rounded-full bg-[radial-gradient(closest-side,var(--color-brand-50),transparent)]"
      />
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
      <p className="mt-10 text-center text-xs text-slate-600">
        © {new Date().getFullYear()} Scanzaa. Trouble signing in? Ask your restaurant owner or
        Scanzaa support.
      </p>
    </div>
  );
}
