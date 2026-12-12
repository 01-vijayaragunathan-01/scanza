import type { Metadata } from 'next';
import { Permission } from '@scanzaa/shared';
import { NoAccess, PageHeader } from '@/components/dashboard/ComingSoon';
import { TeamManager } from '@/components/platform/TeamManager';
import { requirePlatformPermission } from '@/lib/server-session';

export const metadata: Metadata = { title: 'Admins & sales' };

export default async function TeamPage() {
  if (!(await requirePlatformPermission(Permission.PLATFORM_USERS_MANAGE))) {
    return (
      <>
        <PageHeader title="Admins & sales" />
        <NoAccess />
      </>
    );
  }
  return <TeamManager />;
}
