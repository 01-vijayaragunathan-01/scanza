import type { Metadata } from 'next';
import { getSiteRestaurant } from '@/components/site/data';
import { FeedbackForm } from '@/components/site/FeedbackForm';

type Props = { params: Promise<{ slug: string }> };

export const metadata: Metadata = { title: 'Feedback' };

/** {slug}.scanzaa.in/feedback — anonymous guest feedback (SCANZAA.md Prompt 32). */
export default async function TenantFeedbackPage({ params }: Props) {
  const { slug } = await params;
  const r = await getSiteRestaurant(slug);
  if (!r.ok) return null; // the layout already shows why
  return <FeedbackForm slug={slug} restaurantName={r.data.name} />;
}
