import type { Metadata } from 'next';
import { NoAccess, PageHeader } from '@/components/dashboard/ComingSoon';
import { TablesManager } from '@/components/restaurant/tables/TablesManager';
import { restaurantSection } from '@/lib/server-session';

export const metadata: Metadata = { title: 'Tables & QR' };

export default async function TablesPage({
  params,
}: {
  params: Promise<{ restaurantId: string }>;
}) {
  const { restaurantId } = await params;
  const { allowed, item } = await restaurantSection(restaurantId, 'tables');
  if (!allowed) {
    return (
      <>
        <PageHeader title={item.label} />
        <NoAccess />
      </>
    );
  }
  return <TablesManager restaurantId={restaurantId} />;
}
