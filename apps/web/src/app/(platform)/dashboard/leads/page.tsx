import type { Metadata } from 'next';
import { Permission } from '@scanzaa/shared';
import { NoAccess, PageHeader } from '@/components/dashboard/ComingSoon';
import { LeadsBoard } from '@/components/platform/LeadsBoard';
import { requirePlatformPermission } from '@/lib/server-session';

export const metadata: Metadata = { title: 'Leads' };

export default async function LeadsPage() {
  if (!(await requirePlatformPermission(Permission.LEADS_MANAGE))) {
    return (
      <>
        <PageHeader title="Leads" />
        <NoAccess />
      </>
    );
  }
  return <LeadsBoard />;
}
