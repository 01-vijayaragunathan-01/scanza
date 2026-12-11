import type { Metadata } from 'next';
import { NoAccess, PageHeader } from '@/components/dashboard/ComingSoon';
import { KitchenBoard } from '@/components/restaurant/live/KitchenBoard';
import { restaurantSection } from '@/lib/server-session';

export const metadata: Metadata = { title: 'Kitchen' };

/** Kitchen display: New / Preparing / Ready, item taps, sold-out list, sound for new orders. */
export default async function Page({ params }: { params: Promise<{ restaurantId: string }> }) {
  const { restaurantId } = await params;
  const { allowed, item } = await restaurantSection(restaurantId, 'kitchen');
  if (!allowed) {
    return (
      <>
        <PageHeader title={item.label} />
        <NoAccess />
      </>
    );
  }
  return <KitchenBoard restaurantId={restaurantId} />;
}
