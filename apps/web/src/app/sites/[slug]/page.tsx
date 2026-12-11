import Link from 'next/link';
import { TenantHero } from '@/components/tenant/TenantHero';
import { DishCard } from '@/components/tenant/MenuParts';
import { getSiteMenu, getSiteRestaurant } from '@/components/site/data';
import { BrowseNotice, HomeCta } from '@/components/site/HomeBits';
import { cn } from '@/lib/cn';

type Props = { params: Promise<{ slug: string }> };

const FEATURED_MAX = 6;

/** Tenant home: hero in the theme's style, featured dishes, the way into the menu. */
export default async function TenantHomePage({ params }: Props) {
  const { slug } = await params;
  const [r, m] = await Promise.all([getSiteRestaurant(slug), getSiteMenu(slug)]);
  if (!r.ok) return null; // the layout already shows why
  const { theme, currency, orderingMode } = r.data;
  const featured = m.ok
    ? m.data.categories
        .flatMap((c) => c.dishes)
        .filter((d) => d.isFeatured)
        .sort((a, b) => Number(b.isAvailable) - Number(a.isAvailable))
        .slice(0, FEATURED_MAX)
    : [];
  const menuStyle = theme.layout.menuStyle;

  return (
    <>
      <TenantHero
        hero={theme.hero}
        heroStyle={theme.layout.heroStyle}
        action={<HomeCta slug={slug} orderingMode={orderingMode} />}
      />
      <div className="mx-auto max-w-6xl px-4 py-8 @3xl:px-8 @3xl:py-12">
        <BrowseNotice slug={slug} orderingMode={orderingMode} className="mb-8" />
        {featured.length > 0 && (
          <section aria-labelledby="featured-title">
            <h2
              id="featured-title"
              className="mb-4 font-(family-name:--t-font-heading) text-2xl font-bold @3xl:text-3xl"
            >
              Featured dishes
            </h2>
            <div
              className={cn(
                menuStyle === 'grid' && 'grid grid-cols-2 gap-3 @2xl:grid-cols-3',
                menuStyle === 'cards' && 'grid gap-3 @3xl:grid-cols-2',
                menuStyle === 'list' && '@3xl:grid @3xl:grid-cols-2 @3xl:gap-x-10',
              )}
            >
              {featured.map((d) => (
                <DishCard
                  key={d.id}
                  dish={d}
                  menuStyle={menuStyle}
                  currency={currency}
                  canOrder={false}
                />
              ))}
            </div>
          </section>
        )}
        <div className={cn('flex justify-center', featured.length > 0 && 'mt-8')}>
          <Link href="/menu" className="t-btn btn-shine h-12 px-6 text-base">
            See the full menu
          </Link>
        </div>
      </div>
    </>
  );
}
