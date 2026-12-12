import { Bebas_Neue, Inter, Plus_Jakarta_Sans, Rubik } from 'next/font/google';

/** Body text (SCANZAA.md Part 8). */
export const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });

/** Headings. */
export const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-jakarta',
  weight: ['500', '600', '700', '800'],
  display: 'swap',
});

/**
 * Landing page only (app/(marketing)/layout.tsx): display headings. Bebas Neue (SIL OFL) stands in for Franchise,
 * whose official source (Lost Type) offers personal-use licences only. With licensed Franchise files, swap this for
 * next/font/local pointing at them and keep the same variable name.
 */
export const display = Bebas_Neue({
  subsets: ['latin'],
  weight: '400',
  variable: '--font-display',
  display: 'swap',
});

/** Landing page only: body text. */
export const rubik = Rubik({ subsets: ['latin'], variable: '--font-rubik', display: 'swap' });
