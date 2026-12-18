import type { Metadata } from 'next';
import { NoAccess, PageHeader } from '@/components/dashboard/ComingSoon';
import { BillScreen } from '@/components/restaurant/billing/BillScreen';
import { restaurantSection } from '@/lib/server-session';

export const metadata: Metadata = { title: 'Bill' };

/** /r/[restaurantId]/billing/[billId] — one bill: edit, print, mark paid, void. */
export default async function BillPage({
  params,
}: {
  params: Promise<{ restaurantId: string; billId: string }>;
}) {
  const { restaurantId, billId } = await params;
  const { allowed, item } = await restaurantSection(restaurantId, 'billing');
  if (!allowed) {
    return (
      <>
        <PageHeader title={item.label} />
        <NoAccess />
      </>
    );
  }
  return <BillScreen restaurantId={restaurantId} billId={billId} />;
}
