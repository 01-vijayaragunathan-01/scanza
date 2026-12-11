import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ComingSoon, NoAccess, PageHeader } from '@/components/dashboard/ComingSoon';
import { canSee, itemForSegments, platformNav } from '@/components/dashboard/nav';
import { requireUser } from '@/lib/server-session';

type Props = { params: Promise<{ section: string[] }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const item = itemForSegments(platformNav, (await params).section);
  return { title: item?.label ?? 'Not found' };
}

/**
 * Stand-in for platform sections until their screens land (Prompt 15 adds real routes, which take precedence
 * over this catch-all). Still enforces the permission matrix server-side.
 */
export default async function PlatformSectionPage({ params }: Props) {
  const { section } = await params;
  const item = itemForSegments(platformNav, section);
  if (!item || item.segment === '') notFound();

  const me = await requireUser();
  if (!canSee(item, [me.platformRole])) {
    return (
      <>
        <PageHeader title={item.label} />
        <NoAccess />
      </>
    );
  }
  return <ComingSoon title={item.label} />;
}
