import type { Metadata } from 'next';
import { NoAccess, PageHeader } from '@/components/dashboard/ComingSoon';
import { KiosksManager } from '@/components/restaurant/kiosks/KiosksManager';
import { restaurantSection } from '@/lib/server-session';

export const metadata: Metadata = { title: 'Kiosks' };

/** /r/[restaurantId]/kiosks — Owner and Manager (SCANZAA.md Prompt 26). */
export default async function KiosksPage({
  params,
}: {
  params: Promise<{ restaurantId: string }>;
}) {
  const { restaurantId } = await params;
  const { allowed, item } = await restaurantSection(restaurantId, 'kiosks');
  if (!allowed) {
    return (
      <>
        <PageHeader title={item.label} />
        <NoAccess />
      </>
    );
  }
  return <KiosksManager restaurantId={restaurantId} />;
}
