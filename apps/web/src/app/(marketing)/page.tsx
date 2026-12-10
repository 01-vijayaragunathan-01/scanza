import type { Metadata } from 'next';
import { CtaBand } from '@/components/landing/CtaBand';
import { Faq, faqs } from '@/components/landing/Faq';
import { Features } from '@/components/landing/Features';
import { Hero } from '@/components/landing/Hero';
import { HowItWorks } from '@/components/landing/HowItWorks';
import { OrderingModes } from '@/components/landing/OrderingModes';
import { Pricing } from '@/components/landing/Pricing';
import { Roles } from '@/components/landing/Roles';
import { ThemeShowcase } from '@/components/landing/ThemeShowcase';
import { site } from '@/config/site';

const title = 'Renza: restaurant websites, QR table ordering and kitchen display';
const description =
  'Give your restaurant its own website, a QR code on every table, a waiter app and a live kitchen screen, all managed from one dashboard.';

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    url: '/',
    siteName: site.name,
    title,
    description,
    locale: 'en_IN',
  },
  twitter: { card: 'summary_large_image', title, description },
};

/** FAQ structured data for search results (answers are the same text as on the page). */
const faqJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: faqs.map((f) => ({
    '@type': 'Question',
    name: f.q,
    acceptedAnswer: { '@type': 'Answer', text: f.a },
  })),
};

export default function HomePage() {
  return (
    <>
      <Hero />
      <Features />
      <HowItWorks />
      <OrderingModes />
      <Roles />
      <ThemeShowcase />
      <Pricing />
      <Faq />
      <CtaBand />
      <script
        type="application/ld+json"
        // Static, server-built JSON (no user input).
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd).replace(/</g, '\u003c') }}
      />
    </>
  );
}
