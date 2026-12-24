import type { Metadata } from 'next';
import { Permission } from '@scanzaa/shared';
import { NoAccess, PageHeader } from '@/components/dashboard/ComingSoon';
import { LeadWorkspace } from '@/components/platform/LeadWorkspace';
import { requirePlatformPermission } from '@/lib/server-session';

export const metadata: Metadata = { title: 'Website request' };

/** One lead: its website request, files and the notes thread (SCANZAA.md Prompt 35). */
export default async function LeadPage({ params }: { params: Promise<{ leadId: string }> }) {
  if (!(await requirePlatformPermission(Permission.LEADS_MANAGE))) {
    return (
      <>
        <PageHeader title="Website request" />
        <NoAccess />
      </>
    );
  }
  const { leadId } = await params;
  return <LeadWorkspace leadId={leadId} />;
}
