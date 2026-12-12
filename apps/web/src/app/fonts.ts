import { Bricolage_Grotesque, Geist, Inter, Plus_Jakarta_Sans } from 'next/font/google';

/** Body text (SCANZAA.md Part 8). */
export const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });

/** Headings. */
export const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-jakarta',
  weight: ['500', '600', '700', '800'],
  display: 'swap',
});

/** Landing page only (app/(marketing)/layout.tsx): display headings. */
export const bricolage = Bricolage_Grotesque({
  subsets: ['latin'],
  variable: '--font-bricolage',
  axes: ['opsz'],
  display: 'swap',
});

/** Landing page only: body text. */
export const geist = Geist({ subsets: ['latin'], variable: '--font-geist', display: 'swap' });
