import type { Metadata } from 'next';
import { Permission } from '@scanzaa/shared';
import { NoAccess, PageHeader } from '@/components/dashboard/ComingSoon';
import { RestaurantInsights } from '@/components/platform/Insights';
import { requirePlatformPermission } from '@/lib/server-session';

export const metadata: Metadata = { title: 'Insights' };

/** Super Admin only (SCANZAA.md Prompt 33). */
export default async function InsightsPage() {
  if (!(await requirePlatformPermission(Permission.INSIGHTS_VIEW))) {
    return (
      <>
        <PageHeader title="Insights" />
        <NoAccess />
      </>
    );
  }
  return <RestaurantInsights />;
}
