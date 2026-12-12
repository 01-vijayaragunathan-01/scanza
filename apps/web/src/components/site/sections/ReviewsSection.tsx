import { Quote, Star } from 'lucide-react';
import type { SiteDecor, SiteReview, SiteSectionOf } from '@scanzaa/shared';
import { cn } from '@/lib/cn';
import { SectionHeading, SectionShell, type SectionTone } from './parts';
import { Scroller } from './Scroller';

/**
 * Reviews the restaurant entered itself (Scanzaa never invents any). Cards, a swipeable row or large quotes.
 */
export function ReviewsSection({
  section: s,
  decor,
  tone,
}: {
  section: SiteSectionOf<'reviews'>;
  decor: SiteDecor;
  tone: SectionTone;
}) {
  const items = s.items;
  const avg = items.reduce((n, r) => n + r.rating, 0) / Math.max(items.length, 1);

  return (
    <SectionShell id="reviews" tone={tone} labelledBy="reviews-title">
      <SectionHeading
        id="reviews-title"
        title={s.title || 'What our guests say'}
        subtitle={s.subtitle}
        decor={decor}
      />
      {items.length > 1 && (
        <p className="-mt-4 mb-10 flex items-center justify-center gap-2 text-sm text-(--t-muted)">
          <Stars rating={Math.round(avg)} />
          <span>
            <span className="font-semibold text-(--t-text)">{avg.toFixed(1)}</span> from{' '}
            {items.length} reviews
          </span>
        </p>
      )}

      {s.variant === 'quote' ? (
        <Scroller label={s.title || 'Reviews'} full>
          {items.map((r, i) => (
            <li key={i} className="w-full shrink-0 snap-center px-2">
              <figure className="mx-auto max-w-3xl text-center">
                <Quote className="mx-auto size-10 text-(--t-primary-text) opacity-60" aria-hidden />
                <blockquote className="mt-4 font-(family-name:--t-font-heading) text-2xl leading-snug text-balance italic @3xl:text-3xl">
                  “{r.text}”
                </blockquote>
                <figcaption className="mt-6">
                  <Stars rating={r.rating} className="justify-center" />
                  <Byline review={r} className="mt-2 justify-center" />
                </figcaption>
              </figure>
            </li>
          ))}
        </Scroller>
      ) : s.variant === 'carousel' ? (
        <Scroller label={s.title || 'Reviews'}>
          {items.map((r, i) => (
            <li key={i} className="w-80 shrink-0 snap-start">
              <ReviewCard review={r} />
            </li>
          ))}
        </Scroller>
      ) : (
        <ul className="grid gap-5 @3xl:grid-cols-2 @5xl:grid-cols-3">
          {items.map((r, i) => (
            <li key={i}>
              <ReviewCard review={r} />
            </li>
          ))}
        </ul>
      )}
    </SectionShell>
  );
}

function ReviewCard({ review: r }: { review: SiteReview }) {
  return (
    <figure className="flex h-full flex-col rounded-(--t-card-radius) border border-(--t-line) bg-(--t-bg) p-6 shadow-sm">
      <Stars rating={r.rating} />
      <blockquote className="mt-4 flex-1 text-pretty">“{r.text}”</blockquote>
      <figcaption className="mt-5 border-t border-(--t-line) pt-4">
        <Byline review={r} />
      </figcaption>
    </figure>
  );
}

function Stars({ rating, className }: { rating: number; className?: string }) {
  return (
    <span
      role="img"
      aria-label={`${rating} out of 5 stars`}
      className={cn('flex gap-0.5', className)}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          aria-hidden
          className={cn(
            'size-4',
            n <= rating ? 'fill-(--t-accent) text-(--t-accent)' : 'text-(--t-line)',
          )}
        />
      ))}
    </span>
  );
}

function Byline({ review: r, className }: { review: SiteReview; className?: string }) {
  return (
    <p className={cn('flex flex-wrap items-center gap-x-2 text-sm', className)}>
      <span className="font-semibold">{r.name}</span>
      {r.source && <span className="text-(--t-muted)">· {r.source}</span>}
    </p>
  );
}
