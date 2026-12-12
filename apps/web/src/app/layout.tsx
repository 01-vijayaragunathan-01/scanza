import type { Metadata, Viewport } from 'next';
import { Providers } from './providers';
import { inter, jakarta } from './fonts';
import { publicEnv } from '@/lib/env';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.siteUrl),
  title: { default: 'Scanzaa', template: '%s · Scanzaa' },
  description:
    'Restaurant websites, QR table ordering and live kitchen screens — from one dashboard.',
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#060b0d' },
  ],
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      // The landing page sets data-theme before paint (ThemeScript), so React must not fight it.
      suppressHydrationWarning
      className={`${inter.variable} ${jakarta.variable} scroll-smooth motion-reduce:scroll-auto`}
    >
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
