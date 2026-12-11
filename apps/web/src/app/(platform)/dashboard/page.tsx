import type { Metadata } from 'next';
import { PlatformOverview } from '@/components/platform/PlatformOverview';

export const metadata: Metadata = { title: 'Overview' };

export default function PlatformOverviewPage() {
  return <PlatformOverview />;
}
