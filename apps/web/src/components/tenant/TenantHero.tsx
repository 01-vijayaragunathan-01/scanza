import Image from 'next/image';
import type { ReactNode } from 'react';
import type { TenantTheme } from '@scanzaa/shared';
import { cn } from '@/lib/cn';

/**
 * Hero in the theme's style: `image` (full-bleed photo, dark overlay so white text always reads), `split`
 * (text beside the photo; stacked on narrow screens) or `minimal` (text only). Without a photo, image/split fall
 * back to a gradient of the primary and secondary colours. `eyebrow` (e.g. "North Indian · ₹₹") sits above the
 * title; `align="center"` suits the elegant and warm website templates.
 */
export function TenantHero({
  hero,
  heroStyle,
  action,
  secondaryAction,
  eyebrow,
  align = 'left',
  tall = false,
}: {
  hero: TenantTheme['hero'];
  heroStyle: TenantTheme['layout']['heroStyle'];
  action?: ReactNode;
  secondaryAction?: ReactNode;
  eyebrow?: string;
  align?: 'left' | 'center';
  /** Website home page: a taller photo hero that also sits under a transparent navbar. */
  tall?: boolean;
}) {
  const center = align === 'center';
  const eyebrowEl = eyebrow ? (
    <p className="mb-4 text-xs font-semibold tracking-[0.3em] uppercase opacity-90 @3xl:text-sm">
      {eyebrow}
    </p>
  ) : null;
  const title = (
    <h1
      className={cn(
        'font-(family-name:--t-font-heading) text-4xl leading-[1.08] font-bold text-balance @3xl:text-6xl',
        tall && '@5xl:text-7xl',
      )}
    >
      {hero.title || 'Welcome'}
    </h1>
  );
  const subtitle = hero.subtitle ? (
    <p className={cn('mt-4 max-w-xl text-base text-pretty @3xl:text-xl', center && 'mx-auto')}>
      {hero.subtitle}
    </p>
  ) : null;
  const actions =
    action || secondaryAction ? (
      <div className={cn('mt-8 flex flex-wrap gap-3', center && 'justify-center')}>
        {action}
        {secondaryAction}
      </div>
    ) : null;

  if (heroStyle === 'minimal') {
    return (
      <section className="border-b border-(--t-line) bg-(--t-surface)">
        <div className="mx-auto max-w-6xl px-5 py-16 text-center @3xl:px-8 @3xl:py-24">
          <div className="mx-auto max-w-3xl [&_p]:mx-auto [&>p:not(:first-child)]:text-(--t-muted)">
            {eyebrowEl && <div className="text-(--t-primary-text)">{eyebrowEl}</div>}
            {title}
            {subtitle}
          </div>
          {actions && <div className="flex justify-center">{actions}</div>}
        </div>
      </section>
    );
  }

  const media = hero.imageUrl ? (
    <Image
      src={hero.imageUrl}
      alt=""
      fill
      unoptimized
      priority
      sizes="(min-width: 1024px) 50vw, 100vw"
      className="object-cover"
    />
  ) : (
    <div
      aria-hidden
      className="absolute inset-0 bg-linear-135 from-(--t-primary) to-(--t-secondary)"
    />
  );

  if (heroStyle === 'split') {
    return (
      <section className="bg-(--t-surface)">
        <div className="mx-auto grid max-w-6xl items-center gap-8 px-5 py-12 @3xl:grid-cols-2 @3xl:gap-14 @3xl:px-8 @3xl:py-20">
          <div className="[&>p]:text-(--t-muted)">
            {eyebrowEl && <div className="text-(--t-primary-text)">{eyebrowEl}</div>}
            {title}
            {subtitle}
            {actions}
          </div>
          <div className="relative aspect-[4/3] overflow-hidden rounded-(--t-card-radius) shadow-xl @3xl:aspect-[4/5]">
            {media}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="relative isolate overflow-hidden">
      {media}
      <div
        aria-hidden
        className={cn(
          'absolute inset-0 bg-linear-to-t from-black/80 via-black/45 to-black/30',
          !hero.imageUrl && 'from-black/45 via-black/25 to-black/10',
        )}
      />
      <div
        className={cn(
          'relative mx-auto flex max-w-6xl flex-col px-5 text-white @3xl:px-8',
          tall
            ? 'min-h-[34rem] justify-end pt-28 pb-16 @3xl:min-h-[44rem] @3xl:pb-24'
            : 'min-h-64 justify-end py-10 @3xl:min-h-96 @3xl:py-16',
          center && 'items-center text-center',
          center && tall && 'justify-center',
        )}
      >
        {eyebrowEl}
        {title}
        {subtitle && <div className="text-white/90">{subtitle}</div>}
        {actions}
      </div>
    </section>
  );
}
