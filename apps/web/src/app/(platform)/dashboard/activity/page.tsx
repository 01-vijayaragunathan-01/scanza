import type { Metadata } from 'next';
import { Permission } from '@scanzaa/shared';
import { NoAccess, PageHeader } from '@/components/dashboard/ComingSoon';
import { ActivityLog } from '@/components/platform/ActivityLog';
import { requirePlatformPermission } from '@/lib/server-session';

export const metadata: Metadata = { title: 'Activity log' };

export default async function ActivityPage() {
  if (!(await requirePlatformPermission(Permission.ACTIVITY_VIEW))) {
    return (
      <>
        <PageHeader title="Activity log" />
        <NoAccess />
      </>
    );
  }
  return <ActivityLog />;
}
