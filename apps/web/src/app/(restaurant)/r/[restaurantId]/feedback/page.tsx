import type { Metadata } from 'next';
import { NoAccess, PageHeader } from '@/components/dashboard/ComingSoon';
import { FeedbackBoard } from '@/components/restaurant/feedback/FeedbackBoard';
import { restaurantSection } from '@/lib/server-session';

export const metadata: Metadata = { title: 'Feedback' };

/** /r/[restaurantId]/feedback — Owner, Manager, platform admins (SCANZAA.md Prompt 32). */
export default async function FeedbackPage({
  params,
}: {
  params: Promise<{ restaurantId: string }>;
}) {
  const { restaurantId } = await params;
  const { allowed, item } = await restaurantSection(restaurantId, 'feedback');
  if (!allowed) {
    return (
      <>
        <PageHeader title={item.label} />
        <NoAccess />
      </>
    );
  }
  return <FeedbackBoard restaurantId={restaurantId} />;
}
