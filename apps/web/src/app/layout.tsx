import type { Metadata, Viewport } from 'next';
import { Providers } from './providers';
import { inter, jakarta } from './fonts';
import './globals.css';

export const metadata: Metadata = {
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
    <html lang="en" className={`${inter.variable} ${jakarta.variable}`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
