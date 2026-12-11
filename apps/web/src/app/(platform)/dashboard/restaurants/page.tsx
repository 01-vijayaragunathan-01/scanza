import type { Metadata } from 'next';
import { RestaurantsList } from '@/components/platform/RestaurantsList';
import { requireUser } from '@/lib/server-session';

export const metadata: Metadata = { title: 'Restaurants' };

/** Every platform role may list restaurants (the API scopes sales executives to their leads). */
export default async function RestaurantsPage() {
  await requireUser();
  return <RestaurantsList />;
}
