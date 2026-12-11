import { ComingSoon } from '@/components/dashboard/ComingSoon';
import { requireUser } from '@/lib/server-session';

export default async function PlatformOverviewPage() {
  const me = await requireUser();
  return (
    <ComingSoon
      title={`Hello, ${me.name.split(' ')[0] ?? me.name}`}
      description="Platform overview: restaurants, today’s orders and recent activity."
    />
  );
}
