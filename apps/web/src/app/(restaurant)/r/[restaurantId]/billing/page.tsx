import type { Metadata } from 'next';
import { NoAccess, PageHeader } from '@/components/dashboard/ComingSoon';
import { BillingBoard } from '@/components/restaurant/billing/BillingBoard';
import { restaurantSection } from '@/lib/server-session';

export const metadata: Metadata = { title: 'Billing' };

/** /r/[restaurantId]/billing — Owner, Manager and Cashier (SCANZAA.md Prompt 24). */
export default async function BillingPage({
  params,
}: {
  params: Promise<{ restaurantId: string }>;
}) {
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
  return <BillingBoard restaurantId={restaurantId} />;
}
