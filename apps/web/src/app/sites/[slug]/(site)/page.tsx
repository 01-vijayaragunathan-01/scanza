import { getSiteMenu, getSiteRestaurant } from '@/components/site/data';
import { HomeCta } from '@/components/site/HomeBits';
import { SiteHome } from '@/components/site/SiteHome';

type Props = { params: Promise<{ slug: string }> };

/** Tenant home: hero and the website sections the restaurant set up (section editor). */
export default async function TenantHomePage({ params }: Props) {
  const { slug } = await params;
  const [r, m] = await Promise.all([getSiteRestaurant(slug), getSiteMenu(slug)]);
  if (!r.ok) return null; // the layout already shows why
  const { theme, qrOrdering } = r.data;
  const dishes = m.ok ? m.data.categories.flatMap((c) => c.dishes) : [];
  return (
    <SiteHome
      theme={theme}
      info={{
        ...r.data,
        offers: m.ok ? m.data.offers : [],
        categoryCount: m.ok ? m.data.categories.length : 0,
      }}
      dishes={dishes}
      menuHref="/menu"
      primaryAction={
        <HomeCta
          slug={slug}
          qrOrdering={qrOrdering}
          onlyAtTable={(theme.layout.homeStyle ?? 'hub') === 'hub'}
        />
      }
    />
  );
}
