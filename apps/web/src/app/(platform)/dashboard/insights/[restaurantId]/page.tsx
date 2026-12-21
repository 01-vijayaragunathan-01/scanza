import type { Metadata } from 'next';
import { Permission } from '@scanzaa/shared';
import { NoAccess, PageHeader } from '@/components/dashboard/ComingSoon';
import { DishInsights } from '@/components/platform/Insights';
import { requirePlatformPermission } from '@/lib/server-session';

export const metadata: Metadata = { title: 'Dish insights' };

/** Super Admin only (SCANZAA.md Prompt 33). */
export default async function DishInsightsPage({
  params,
}: {
  params: Promise<{ restaurantId: string }>;
}) {
  const { restaurantId } = await params;
  if (!(await requirePlatformPermission(Permission.INSIGHTS_VIEW))) {
    return (
      <>
        <PageHeader title="Insights" />
        <NoAccess />
      </>
    );
  }
  return <DishInsights restaurantId={restaurantId} />;
}
