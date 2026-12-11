import { redirect } from 'next/navigation';

/** No separate details page: the breadcrumb's "Details" opens the editor. */
export default async function RestaurantDetailsPage({
  params,
}: {
  params: Promise<{ restaurantId: string }>;
}) {
  const { restaurantId } = await params;
  redirect(`/dashboard/restaurants/${encodeURIComponent(restaurantId)}/edit`);
}
