import type { Metadata } from 'next';
import { NoAccess, PageHeader } from '@/components/dashboard/ComingSoon';
import { LiveBoard } from '@/components/restaurant/live/LiveBoard';
import { restaurantSection } from '@/lib/server-session';

export const metadata: Metadata = { title: 'Live orders' };

/** Manager live board: every active order, filters, accept / cancel / reassign, waiter activity. */
export default async function Page({ params }: { params: Promise<{ restaurantId: string }> }) {
  const { restaurantId } = await params;
  const { allowed, item } = await restaurantSection(restaurantId, 'orders');
  if (!allowed) {
    return (
      <>
        <PageHeader title={item.label} />
        <NoAccess />
      </>
    );
  }
  return <LiveBoard restaurantId={restaurantId} />;
}
