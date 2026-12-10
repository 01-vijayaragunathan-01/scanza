import type { Metadata, Viewport } from 'next';
import { Providers } from './providers';
import { inter, jakarta } from './fonts';
import { publicEnv } from '@/lib/env';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.siteUrl),
  title: { default: 'Renza', template: '%s · Renza' },
  description:
    'Restaurant websites, QR table ordering and live kitchen screens — from one dashboard.',
};

export const viewport: Viewport = {
  themeColor: '#0e7490',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${jakarta.variable} scroll-smooth motion-reduce:scroll-auto`}
    >
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
