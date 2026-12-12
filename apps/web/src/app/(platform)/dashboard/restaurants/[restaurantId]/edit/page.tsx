import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Permission, type RestaurantDetailDto } from '@scanzaa/shared';
import { NoAccess, PageHeader } from '@/components/dashboard/ComingSoon';
import { RestaurantWizard } from '@/components/restaurant-wizard/RestaurantWizard';
import { requirePlatformPermission, serverApi } from '@/lib/server-session';

export const metadata: Metadata = { title: 'Edit website' };

/** The Add Website wizard in edit mode: details, ordering mode, branding and theme. */
export default async function EditRestaurantPage({
  params,
}: {
  params: Promise<{ restaurantId: string }>;
}) {
  if (!(await requirePlatformPermission(Permission.RESTAURANT_THEME_EDIT))) {
    return (
      <>
        <PageHeader title="Edit website" />
        <NoAccess />
      </>
    );
  }
  const { restaurantId } = await params;
  const { body } = await serverApi<RestaurantDetailDto>(
    `/restaurants/${encodeURIComponent(restaurantId)}`,
  );
  if (!body?.success) notFound();
  const r = body.data;
  return (
    <>
      <PageHeader
        title={`Edit ${r.name}`}
        description="Changes go live on the site as soon as you save."
      />
      <RestaurantWizard key={r.id} mode="edit" restaurant={r} />
    </>
  );
}
