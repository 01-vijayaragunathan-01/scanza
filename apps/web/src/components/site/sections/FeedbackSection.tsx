import Link from 'next/link';
import { MessageSquareHeart, Star } from 'lucide-react';
import type { SiteDecor, SiteSectionOf } from '@scanzaa/shared';
import { SectionShell, type SectionTone } from './parts';

/** Invites guests to the feedback page, with their average rating when there is one (Prompt 34). */
export function FeedbackSection({
  section: s,
  rating,
  tone,
}: {
  section: SiteSectionOf<'feedback'>;
  rating: { average: number; count: number } | null;
  decor: SiteDecor;
  tone: SectionTone;
}) {
  const body = (
    <>
      <span className="grid size-12 shrink-0 place-items-center rounded-full bg-(--t-primary-soft) text-(--t-primary-soft-text)">
        <MessageSquareHeart className="size-6" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <h2 id="feedback-title" className="font-(family-name:--t-font-heading) text-xl font-bold">
          {s.title || 'Tell us how we did'}
        </h2>
        {s.subtitle && <p className="mt-1 text-sm text-(--t-muted)">{s.subtitle}</p>}
        {rating && (
          <p className="mt-2 inline-flex items-center gap-1.5 text-sm">
            <Star className="size-4 fill-amber-400 text-amber-500" aria-hidden />
            <strong>{rating.average.toFixed(1)}</strong>
            <span className="text-(--t-muted)">from {rating.count} guest ratings</span>
          </p>
        )}
      </div>
      <Link href="/feedback" className="t-btn btn-shine h-11 shrink-0 px-5 text-sm">
        Leave feedback
      </Link>
    </>
  );
  return (
    <SectionShell id="feedback" tone={tone} labelledBy="feedback-title">
      <div
        className={
          s.variant === 'banner'
            ? 'flex flex-col items-start gap-4 rounded-(--t-card-radius) bg-(--t-primary-soft) p-6 @2xl:flex-row @2xl:items-center'
            : 't-card mx-auto flex max-w-2xl flex-col items-start gap-4 p-6 @2xl:flex-row @2xl:items-center'
        }
      >
        {body}
      </div>
    </SectionShell>
  );
}
