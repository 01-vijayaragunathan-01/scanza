import type { ReactNode } from 'react';
import { Footer } from '@/components/landing/Footer';
import { LandingBackground } from '@/components/landing/LandingBackground';
import { LandingMotion } from '@/components/landing/LandingMotion';
import { Navbar } from '@/components/landing/Navbar';
import { themeScript } from '@/components/landing/theme';
import { display, rubik } from '../fonts';

export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {/* Sets the saved/system theme before the first paint (no flash). Static string, no user input. */}
      <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      <div className={`${display.variable} ${rubik.variable} landing-fonts`}>
        <div id="top" />
        <a
          href="#main"
          className="sr-only z-50 rounded-lg bg-background px-4 py-2 font-medium text-brand-800 shadow-pop focus:not-sr-only focus:fixed focus:left-4 focus:top-4 dark:text-brand-300"
        >
          Skip to content
        </a>
        <Navbar />
        <LandingMotion>
          <LandingBackground />
          <main id="main">{children}</main>
          <Footer />
        </LandingMotion>
      </div>
    </>
  );
}
