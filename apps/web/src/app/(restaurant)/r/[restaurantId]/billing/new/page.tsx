import type { Metadata } from 'next';
import { NoAccess, PageHeader } from '@/components/dashboard/ComingSoon';
import { QuickBill } from '@/components/restaurant/billing/QuickBill';
import { restaurantSection } from '@/lib/server-session';

export const metadata: Metadata = { title: 'Quick bill' };

/** /r/[restaurantId]/billing/new (SCANZAA.md Prompt 25): Owner, Manager and Cashier. */
export default async function Page({ params }: { params: Promise<{ restaurantId: string }> }) {
  const { restaurantId } = await params;
  const { allowed, item } = await restaurantSection(restaurantId, 'billing');
  if (!allowed) {
    return (
      <>
        <PageHeader title={item.label} />
        <NoAccess />
      </>
    );
  }
  return <QuickBill restaurantId={restaurantId} />;
}
