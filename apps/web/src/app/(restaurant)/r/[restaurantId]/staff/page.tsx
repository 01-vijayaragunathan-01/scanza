import type { Metadata } from 'next';
import { NoAccess, PageHeader } from '@/components/dashboard/ComingSoon';
import { StaffManager } from '@/components/restaurant/staff/StaffManager';
import { restaurantSection } from '@/lib/server-session';

export const metadata: Metadata = { title: 'Staff' };

export default async function StaffPage({ params }: { params: Promise<{ restaurantId: string }> }) {
  const { restaurantId } = await params;
  const { allowed, item } = await restaurantSection(restaurantId, 'staff');
  if (!allowed) {
    return (
      <>
        <PageHeader title={item.label} />
        <NoAccess />
      </>
    );
  }
  return <StaffManager restaurantId={restaurantId} />;
}
