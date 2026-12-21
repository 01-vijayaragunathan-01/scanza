import type { Metadata } from 'next';
import { NoAccess, PageHeader } from '@/components/dashboard/ComingSoon';
import { OffersManager } from '@/components/restaurant/offers/OffersManager';
import { restaurantSection } from '@/lib/server-session';

export const metadata: Metadata = { title: 'Offers' };

/** /r/[restaurantId]/offers — Owner, Manager, platform admins (SCANZAA.md Prompt 31). */
export default async function OffersPage({
  params,
}: {
  params: Promise<{ restaurantId: string }>;
}) {
  const { restaurantId } = await params;
  const { allowed, item } = await restaurantSection(restaurantId, 'offers');
  if (!allowed) {
    return (
      <>
        <PageHeader title={item.label} />
        <NoAccess />
      </>
    );
  }
  return <OffersManager restaurantId={restaurantId} />;
}
