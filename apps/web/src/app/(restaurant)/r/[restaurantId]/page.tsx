import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { RestaurantOverview } from '@/components/restaurant/RestaurantOverview';
import { canSee, restaurantAccess, restaurantNav, visibleItems } from '@/components/dashboard/nav';
import { requireUser } from '@/lib/server-session';

type Props = { params: Promise<{ restaurantId: string }> };

export const metadata: Metadata = { title: 'Overview' };

/** Owners / managers / admins see the overview; waiters and chefs go straight to their own screen. */
export default async function RestaurantHomePage({ params }: Props) {
  const { restaurantId } = await params;
  const me = await requireUser();
  const access = restaurantAccess(me, restaurantId);
  if (!access) notFound();

  const overview = restaurantNav.find((i) => i.segment === '')!;
  if (!canSee(overview, access.roles)) {
    const first = visibleItems(restaurantNav, access.roles)[0];
    if (!first) notFound();
    redirect(`/r/${restaurantId}/${first.segment}`);
  }
  return <RestaurantOverview restaurantId={restaurantId} />;
}
