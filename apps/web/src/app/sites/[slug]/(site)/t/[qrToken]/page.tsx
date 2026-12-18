import type { Metadata } from 'next';
import { ScanTable } from '@/components/site/ScanTable';

type Props = { params: Promise<{ slug: string; qrToken: string }> };

export const metadata: Metadata = {
  title: 'Your table',
  robots: { index: false, follow: false },
};

/** What a table's QR code opens: {slug}.scanzaa.in/t/{qrToken}. */
export default async function TenantScanPage({ params }: Props) {
  const { slug, qrToken } = await params;
  return <ScanTable slug={slug} qrToken={qrToken} />;
}
