import type { Metadata } from 'next';
import { getSiteRestaurant } from '@/components/site/data';
import { OrderTracker } from '@/components/site/OrderTracker';

type Props = { params: Promise<{ slug: string }> };

export const metadata: Metadata = {
  title: 'Your orders',
  robots: { index: false, follow: false },
};

/** Live tracking for the orders placed from this tab's table (session from sessionStorage). */
export default async function TenantOrdersPage({ params }: Props) {
  const { slug } = await params;
  const r = await getSiteRestaurant(slug);
  if (!r.ok) return null;
  return (
    <OrderTracker
      slug={slug}
      currency={r.data.currency}
      taxPercent={r.data.taxPercent}
      pricesIncludeTax={r.data.pricesIncludeTax}
    />
  );
}
