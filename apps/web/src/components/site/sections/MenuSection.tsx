import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { PublicMenuDishDto, SiteDecor, SiteSectionOf } from '@scanzaa/shared';
import { VegMark } from '@/components/tenant/MenuParts';
import { formatPrice } from '@/components/tenant/theme';
import { cn } from '@/lib/cn';
import { headingAlign, SectionHeading, SectionShell, type SectionTone } from './parts';
import { Scroller } from './Scroller';

/** Which dishes the menu section shows: featured first (topped up with others), available before sold out. */
export function pickDishes(
  all: PublicMenuDishDto[],
  section: SiteSectionOf<'menu'>,
): PublicMenuDishDto[] {
  const available = all.filter((d) => d.isAvailable);
  const pool =
    section.source === 'featured'
      ? [...available.filter((d) => d.isFeatured), ...available.filter((d) => !d.isFeatured)]
      : available;
  return pool.slice(0, section.limit);
}

/** Signature dishes with their photos, and the way to the full menu. */
export function MenuSection({
  section: s,
  dishes,
  currency,
  decor,
  tone,
  menuHref,
}: {
  section: SiteSectionOf<'menu'>;
  /** Already picked (pickDishes). */
  dishes: PublicMenuDishDto[];
  currency: string;
  decor: SiteDecor;
  tone: SectionTone;
  /** "/menu" on the live site; the editor preview passes "#". */
  menuHref: string;
}) {
  const cta = (
    <div className={cn('mt-10 flex', headingAlign(decor) === 'center' ? 'justify-center' : '')}>
      <Link href={menuHref} className="t-btn btn-shine h-12 px-6 text-base">
        See the full menu <ArrowRight className="size-4" aria-hidden />
      </Link>
    </div>
  );

  return (
    <SectionShell id="menu-highlights" tone={tone} labelledBy="menu-title">
      <SectionHeading
        id="menu-title"
        title={s.title || 'Our menu'}
        subtitle={s.subtitle}
        decor={decor}
        eyebrow={decor === 'elegant' ? 'From the kitchen' : undefined}
      />
      {s.variant === 'list' ? (
        <ul className="grid gap-x-12 gap-y-7 @3xl:grid-cols-2">
          {dishes.map((d) => (
            <li key={d.id} className="flex gap-4">
              {d.imageUrl && (
                <div className="relative size-16 shrink-0 overflow-hidden rounded-full @3xl:size-20">
                  <Image
                    src={d.imageUrl}
                    alt=""
                    fill
                    unoptimized
                    sizes="80px"
                    className="object-cover"
                  />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-3">
                  <h3 className="flex items-center gap-2 font-(family-name:--t-font-heading) text-lg font-semibold">
                    <VegMark isVeg={d.isVeg} />
                    {d.name}
                  </h3>
                  <span
                    aria-hidden
                    className="min-w-6 flex-1 translate-y-[-0.3em] border-b border-dotted border-(--t-line)"
                  />
                  <span className="font-semibold text-(--t-primary-text) tabular-nums">
                    {formatPrice(d.priceInPaise, currency)}
                  </span>
                </div>
                {d.description && (
                  <p className="mt-1 text-sm text-pretty text-(--t-muted)">{d.description}</p>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : s.variant === 'carousel' ? (
        <Scroller label={s.title || 'Our menu'}>
          {dishes.map((d) => (
            <li key={d.id} className="w-72 shrink-0 snap-start @3xl:w-80">
              <DishTile dish={d} currency={currency} />
            </li>
          ))}
        </Scroller>
      ) : (
        <ul className="grid gap-5 @xl:grid-cols-2 @4xl:grid-cols-3">
          {dishes.map((d) => (
            <li key={d.id}>
              <DishTile dish={d} currency={currency} />
            </li>
          ))}
        </ul>
      )}
      {cta}
    </SectionShell>
  );
}

/** Photo card for the home page; without a photo it becomes a calm text card with an accent edge. */
function DishTile({ dish: d, currency }: { dish: PublicMenuDishDto; currency: string }) {
  return (
    <article
      className={cn(
        'group flex h-full flex-col overflow-hidden rounded-(--t-card-radius) border border-(--t-line) bg-(--t-bg) shadow-sm',
        !d.imageUrl && 'border-t-4 border-t-(--t-primary)',
      )}
    >
      {d.imageUrl && (
        <div className="relative aspect-[4/3] overflow-hidden">
          <Image
            src={d.imageUrl}
            alt=""
            fill
            unoptimized
            sizes="(min-width: 1024px) 360px, 90vw"
            className="object-cover transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none"
          />
          {d.isFeatured && (
            <span className="absolute top-3 left-3 rounded-full bg-(--t-accent) px-2.5 py-1 text-xs font-semibold text-(--t-on-accent)">
              Chef’s pick
            </span>
          )}
        </div>
      )}
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="flex items-start gap-2 font-(family-name:--t-font-heading) text-lg leading-snug font-semibold">
            <VegMark isVeg={d.isVeg} className="mt-1" />
            {d.name}
          </h3>
          <span className="shrink-0 font-semibold text-(--t-primary-text) tabular-nums">
            {formatPrice(d.priceInPaise, currency)}
          </span>
        </div>
        {d.description && (
          <p className="mt-2 line-clamp-3 text-sm text-pretty text-(--t-muted)">{d.description}</p>
        )}
      </div>
    </article>
  );
}
