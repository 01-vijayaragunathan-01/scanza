import type { Metadata } from 'next';
import { Permission } from '@scanzaa/shared';
import { NoAccess, PageHeader } from '@/components/dashboard/ComingSoon';
import { RequestsQueue } from '@/components/platform/RequestsQueue';
import { requirePlatformPermission } from '@/lib/server-session';

export const metadata: Metadata = { title: 'Website requests' };

/** The Scanzaa team's queue of website requests from Sales Executives (SCANZAA.md Prompt 35). */
export default async function RequestsPage() {
  if (!(await requirePlatformPermission(Permission.RESTAURANT_CREATE_DELETE))) {
    return (
      <>
        <PageHeader title="Website requests" />
        <NoAccess />
      </>
    );
  }
  return <RequestsQueue />;
}
