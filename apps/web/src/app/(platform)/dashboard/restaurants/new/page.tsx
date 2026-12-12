import type { Metadata } from 'next';
import { Permission } from '@scanzaa/shared';
import { NoAccess, PageHeader } from '@/components/dashboard/ComingSoon';
import { RestaurantWizard } from '@/components/restaurant-wizard/RestaurantWizard';
import { requirePlatformPermission } from '@/lib/server-session';

export const metadata: Metadata = { title: 'Add website' };

const ID = /^[A-Za-z0-9_-]{1,64}$/;

/** Add Website wizard (SCANZAA.md Prompt 16). `?lead={id}` comes from "Convert to website" on the leads board. */
export default async function NewRestaurantPage({
  searchParams,
}: {
  searchParams: Promise<{ lead?: string | string[] }>;
}) {
  if (!(await requirePlatformPermission(Permission.RESTAURANT_CREATE_DELETE))) {
    return (
      <>
        <PageHeader title="Add website" />
        <NoAccess />
      </>
    );
  }
  const { lead } = await searchParams;
  const leadId = typeof lead === 'string' && ID.test(lead) ? lead : undefined;
  return (
    <>
      <PageHeader
        title="Add website"
        description="Five steps. Nothing is saved until the last one; you can save it as a draft there."
      />
      <RestaurantWizard key={leadId ?? 'new'} mode="create" leadId={leadId} />
    </>
  );
}
