import type { Metadata } from 'next';
import { NoAccess, PageHeader } from '@/components/dashboard/ComingSoon';
import { DayReport } from '@/components/restaurant/billing/DayReport';
import { restaurantSection } from '@/lib/server-session';

export const metadata: Metadata = { title: 'Day-end report' };

/** /r/[restaurantId]/billing/report (SCANZAA.md Prompt 25): Owner, Manager and Cashier. */
export default async function Page({ params }: { params: Promise<{ restaurantId: string }> }) {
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
  return <DayReport restaurantId={restaurantId} />;
}
