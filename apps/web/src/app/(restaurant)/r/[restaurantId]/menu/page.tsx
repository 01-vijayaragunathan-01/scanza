import type { Metadata } from 'next';
import { NoAccess, PageHeader } from '@/components/dashboard/ComingSoon';
import { MenuManager } from '@/components/restaurant/menu/MenuManager';
import { restaurantSection } from '@/lib/server-session';

export const metadata: Metadata = { title: 'Menu' };

export default async function MenuPage({ params }: { params: Promise<{ restaurantId: string }> }) {
  const { restaurantId } = await params;
  const { allowed, item } = await restaurantSection(restaurantId, 'menu');
  if (!allowed) {
    return (
      <>
        <PageHeader title={item.label} />
        <NoAccess />
      </>
    );
  }
  return <MenuManager restaurantId={restaurantId} />;
}
