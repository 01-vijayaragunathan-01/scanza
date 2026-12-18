import type { Metadata } from 'next';
import { getSiteMenu, getSiteRestaurant } from '@/components/site/data';
import { KioskApp } from '@/components/kiosk/KioskApp';

type Props = { params: Promise<{ slug: string }> };

// A screen inside the restaurant, not a page to find on Google.
export const metadata: Metadata = {
  title: 'Order here',
  robots: { index: false, follow: false },
};

/** {slug}.scanzaa.in/kiosk — the self-order kiosk (SCANZAA.md Prompt 26). Full screen, no site navbar or footer. */
export default async function KioskPage({ params }: Props) {
  const { slug } = await params;
  const [r, m] = await Promise.all([getSiteRestaurant(slug), getSiteMenu(slug)]);
  if (!r.ok) return null; // the layout already shows why
  return <KioskApp slug={slug} restaurant={r.data} initialMenu={m.ok ? m.data : null} />;
}
