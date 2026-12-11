import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ComingSoon, NoAccess, PageHeader } from '@/components/dashboard/ComingSoon';
import {
  canSee,
  itemForSegments,
  restaurantAccess,
  restaurantNav,
} from '@/components/dashboard/nav';
import { requireUser } from '@/lib/server-session';

type Props = { params: Promise<{ restaurantId: string; section: string[] }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const item = itemForSegments(restaurantNav, (await params).section);
  return { title: item?.label ?? 'Not found' };
}

/**
 * Stand-in for restaurant sections until their screens land (Prompts 17 and 19 add real routes, which take
 * precedence over this catch-all). Still enforces the permission matrix server-side.
 */
export default async function RestaurantSectionPage({ params }: Props) {
  const { restaurantId, section } = await params;
  const item = itemForSegments(restaurantNav, section);
  if (!item || item.segment === '') notFound();

  const me = await requireUser();
  const access = restaurantAccess(me, restaurantId);
  if (!access) notFound();
  if (!canSee(item, access.roles)) {
    return (
      <>
        <PageHeader title={item.label} />
        <NoAccess />
      </>
    );
  }
  return <ComingSoon title={item.label} />;
}
