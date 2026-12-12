import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { RestaurantDetailDto } from '@scanzaa/shared';
import { NoAccess, PageHeader } from '@/components/dashboard/ComingSoon';
import { RestaurantWizard } from '@/components/restaurant-wizard/RestaurantWizard';
import { restaurantSection, serverApi } from '@/lib/server-session';

export const metadata: Metadata = { title: 'Settings' };

/**
 * Restaurant settings for the owner (and the Scanzaa team): details, ordering mode, branding and theme.
 * The same editor as /dashboard/restaurants/{id}/edit (SCANZAA.md Prompt 17: reuse the wizard's Theme step).
 */
export default async function SettingsPage({
  params,
}: {
  params: Promise<{ restaurantId: string }>;
}) {
  const { restaurantId } = await params;
  const { allowed, item } = await restaurantSection(restaurantId, 'settings');
  if (!allowed) {
    return (
      <>
        <PageHeader title={item.label} />
        <NoAccess />
      </>
    );
  }
  const { body } = await serverApi<RestaurantDetailDto>(
    `/restaurants/${encodeURIComponent(restaurantId)}`,
  );
  if (!body?.success) notFound();
  return (
    <>
      <PageHeader
        title="Settings"
        description="Restaurant details, how orders are placed, and how the site looks. Changes go live when you save."
      />
      <RestaurantWizard mode="edit" restaurant={body.data} />
    </>
  );
}
