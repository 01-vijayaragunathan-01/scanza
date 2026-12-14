import type { Metadata } from 'next';
import { NoAccess, PageHeader } from '@/components/dashboard/ComingSoon';
import { BillingSettings } from '@/components/restaurant/billing/BillingSettings';
import { restaurantSection } from '@/lib/server-session';

export const metadata: Metadata = { title: 'Billing settings' };

/** /r/[restaurantId]/billing/settings — what every bill shows, GSTIN / FSSAI and their verification (Prompt 23). */
export default async function BillingSettingsPage({
  params,
}: {
  params: Promise<{ restaurantId: string }>;
}) {
  const { restaurantId } = await params;
  const { allowed, item, me } = await restaurantSection(restaurantId, 'billing/settings');
  if (!allowed) {
    return (
      <>
        <PageHeader title={item.label} />
        <NoAccess />
      </>
    );
  }
  const isPlatformAdmin = me.platformRole === 'SUPER_ADMIN' || me.platformRole === 'ADMIN';
  return (
    <>
      <PageHeader
        title="Billing settings"
        description="What every printed bill shows. Entered once, used on every bill."
      />
      <BillingSettings restaurantId={restaurantId} canVerify={isPlatformAdmin} />
    </>
  );
}
