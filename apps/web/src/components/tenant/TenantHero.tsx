import Image from 'next/image';
import type { ReactNode } from 'react';
import type { TenantTheme } from '@renza/shared';
import { cn } from '@/lib/cn';

/**
 * Hero in the theme's style: `image` (full-bleed photo, dark overlay so white text always reads), `split`
 * (text beside the photo; stacked on narrow screens) or `minimal` (text only). Without a photo, image/split fall
 * back to a gradient of the primary and secondary colours.
 */
export function TenantHero({
  hero,
  heroStyle,
  action,
}: {
  hero: TenantTheme['hero'];
  heroStyle: TenantTheme['layout']['heroStyle'];
  action?: ReactNode;
}) {
  const title = (
    <h1 className="font-(family-name:--t-font-heading) text-3xl leading-tight font-bold text-balance @3xl:text-5xl">
      {hero.title || 'Welcome'}
    </h1>
  );
  const subtitle = hero.subtitle ? (
    <p className="mt-3 max-w-xl text-base text-pretty @3xl:text-lg">{hero.subtitle}</p>
  ) : null;

  if (heroStyle === 'minimal') {
    return (
      <section className="border-b border-(--t-line) bg-(--t-surface)">
        <div className="mx-auto max-w-6xl px-4 py-10 text-center @3xl:px-8 @3xl:py-16">
          <div className="mx-auto max-w-2xl [&_p]:mx-auto [&_p]:text-(--t-muted)">
            {title}
            {subtitle}
          </div>
          {action && <div className="mt-6 flex justify-center">{action}</div>}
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
        <div className="mx-auto grid max-w-6xl items-center gap-6 px-4 py-8 @3xl:grid-cols-2 @3xl:gap-10 @3xl:px-8 @3xl:py-14">
          <div className="[&_p]:text-(--t-muted)">
            {title}
            {subtitle}
            {action && <div className="mt-6">{action}</div>}
          </div>
          <div className="relative aspect-[4/3] overflow-hidden rounded-(--t-card-radius)">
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
          'absolute inset-0 bg-linear-to-t from-black/75 via-black/45 to-black/25',
          !hero.imageUrl && 'from-black/45 via-black/25 to-black/10',
        )}
      />
      <div className="relative mx-auto flex min-h-64 max-w-6xl flex-col justify-end px-4 py-10 text-white @3xl:min-h-96 @3xl:px-8 @3xl:py-16">
        {title}
        {subtitle && <div className="text-white/90">{subtitle}</div>}
        {action && <div className="mt-6">{action}</div>}
      </div>
    </section>
  );
}
