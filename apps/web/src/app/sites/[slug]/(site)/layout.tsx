import type { ReactNode } from 'react';
import { getSiteRestaurant } from '@/components/site/data';
import { SiteFooter } from '@/components/site/SiteChrome';
import { siteLinks } from '@/components/site/SiteHome';
import { SiteNavbar, UNDER_NAVBAR } from '@/components/site/SiteNavbar';
import { SiteHeaderActions } from '@/components/site/TableBits';
import { siteOf } from '@scanzaa/shared';
import { cn } from '@/lib/cn';

type Params = { params: Promise<{ slug: string }> };

/**
 * The restaurant's public pages (home, menu, orders, table QR): navbar, footer and skip link around the page.
 * The kiosk (/kiosk) lives outside this group: it is a full-screen app with no site chrome.
 */
export default async function TenantSitePagesLayout({
  params,
  children,
}: Params & { children: ReactNode }) {
  const { slug } = await params;
  const r = await getSiteRestaurant(slug);
  if (!r.ok) return children; // the parent layout already shows why
  const restaurant = r.data;
  const site = siteOf(restaurant.theme);
  const links = siteLinks(site, restaurant);
  const visit = site.sections.find((s) => s.type === 'visit');
  const hours = visit?.type === 'visit' && visit.enabled ? visit.hours : undefined;
  return (
    <>
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-white px-4 py-2 font-medium text-black shadow-lg focus:not-sr-only focus:fixed focus:top-4 focus:left-4"
      >
        Skip to content
      </a>
      <SiteNavbar
        name={restaurant.name}
        logoUrl={restaurant.logoUrl}
        navbar={site.navbar}
        links={links}
        photoHero={restaurant.theme.layout.heroStyle === 'image'}
        actions={<SiteHeaderActions slug={slug} />}
      />
      <main id="main" className={cn('flex-1', UNDER_NAVBAR)}>
        {children}
      </main>
      <SiteFooter
        info={{
          name: restaurant.name,
          logoUrl: restaurant.logoUrl,
          address: restaurant.address,
          phone: restaurant.phone,
          email: visit?.type === 'visit' ? visit.email : undefined,
          hours,
        }}
        footer={site.footer}
        links={links}
      />
    </>
  );
}
