import type { Metadata } from 'next';
import { NoAccess, PageHeader } from '@/components/dashboard/ComingSoon';
import { WaiterTables } from '@/components/restaurant/live/WaiterTables';
import { restaurantSection } from '@/lib/server-session';

export const metadata: Metadata = { title: 'Tables' };

/** Waiter home: table grid, table orders, take an order (when the ordering mode allows). */
export default async function Page({ params }: { params: Promise<{ restaurantId: string }> }) {
  const { restaurantId } = await params;
  const { allowed, item } = await restaurantSection(restaurantId, 'waiter');
  if (!allowed) {
    return (
      <>
        <PageHeader title={item.label} />
        <NoAccess />
      </>
    );
  }
  return <WaiterTables restaurantId={restaurantId} />;
}
