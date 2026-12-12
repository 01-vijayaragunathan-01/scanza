import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { RestaurantDetailDto } from '@scanzaa/shared';
import { NoAccess, PageHeader } from '@/components/dashboard/ComingSoon';
import { WebsiteEditor } from '@/components/restaurant/website/WebsiteEditor';
import { restaurantSection, serverApi } from '@/lib/server-session';

export const metadata: Metadata = { title: 'Website' };

/** Website editor: template, sections, photos, header and footer of the restaurant's public site. */
export default async function WebsitePage({
  params,
}: {
  params: Promise<{ restaurantId: string }>;
}) {
  const { restaurantId } = await params;
  const { allowed, item } = await restaurantSection(restaurantId, 'website');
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
        title="Website"
        description="Pick a template, then edit each section of your home page. The preview updates as you type."
      />
      <WebsiteEditor restaurant={body.data} />
    </>
  );
}
