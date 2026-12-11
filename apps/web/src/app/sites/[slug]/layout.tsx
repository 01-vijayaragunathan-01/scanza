import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { TenantHeader } from '@/components/tenant/TenantHeader';
import { TenantRoot } from '@/components/tenant/TenantRoot';
import { getSiteRestaurant } from '@/components/site/data';
import { SiteFooter, SiteMessage } from '@/components/site/SiteChrome';
import { SiteHeaderActions } from '@/components/site/TableBits';

type Params = { params: Promise<{ slug: string }> };

/**
 * Tenant site shell: {slug}.renza.in is rewritten here by middleware.ts (opening /sites/… directly is a 404).
 * The restaurant's theme becomes CSS variables + fonts on <TenantRoot>; buttons follow its style and shine.
 */
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const r = await getSiteRestaurant(slug);
  if (!r.ok) return { title: 'Restaurant', robots: { index: false, follow: false } };
  const { name, theme, logoUrl } = r.data;
  return {
    title: { absolute: name, template: `%s · ${name}` },
    description: theme.hero.subtitle || `Menu and table ordering for ${name}.`,
    icons: logoUrl ? { icon: logoUrl } : undefined,
  };
}

export async function generateViewport({ params }: Params): Promise<Viewport> {
  const { slug } = await params;
  const r = await getSiteRestaurant(slug);
  return r.ok ? { themeColor: r.data.theme.colors.primary } : {};
}

export default async function TenantSiteLayout({
  params,
  children,
}: Params & { children: ReactNode }) {
  const { slug } = await params;
  const r = await getSiteRestaurant(slug);
  if (!r.ok) {
    if (r.code === 'NOT_FOUND') notFound();
    if (r.code === 'RESTAURANT_NOT_PUBLISHED') {
      // A draft: saved in Renza but not published yet.
      return (
        <SiteMessage
          title="Opening soon"
          message="This restaurant’s website isn’t open yet. Please check again soon."
        />
      );
    }
    return r.code === 'RESTAURANT_UNAVAILABLE' ? (
      <SiteMessage
        title="Temporarily unavailable"
        message="This restaurant’s website is not available right now. Please check again later."
      />
    ) : (
      <SiteMessage
        title="We couldn’t load this page"
        message="Please check your connection and try again in a moment."
      />
    );
  }
  const restaurant = r.data;
  return (
    <TenantRoot theme={restaurant.theme} className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-white px-4 py-2 font-medium text-black shadow-lg focus:not-sr-only focus:fixed focus:top-4 focus:left-4"
      >
        Skip to content
      </a>
      <TenantHeader
        name={restaurant.name}
        logoUrl={restaurant.logoUrl}
        href="/"
        actions={<SiteHeaderActions slug={slug} />}
      />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter restaurant={restaurant} />
    </TenantRoot>
  );
}
