import type { Metadata } from 'next';
import { NoAccess, PageHeader } from '@/components/dashboard/ComingSoon';
import { WaiterOrders } from '@/components/restaurant/live/WaiterOrders';
import { restaurantSection } from '@/lib/server-session';

export const metadata: Metadata = { title: 'My orders' };

/** Waiter: my active orders, ready ones on top with sound + vibration. */
export default async function Page({ params }: { params: Promise<{ restaurantId: string }> }) {
  const { restaurantId } = await params;
  const { allowed, item } = await restaurantSection(restaurantId, 'waiter/orders');
  if (!allowed) {
    return (
      <>
        <PageHeader title={item.label} />
        <NoAccess />
      </>
    );
  }
  return <WaiterOrders restaurantId={restaurantId} />;
}
