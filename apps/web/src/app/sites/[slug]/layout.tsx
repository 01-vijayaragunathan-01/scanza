import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { TenantRoot } from '@/components/tenant/TenantRoot';
import { getSiteRestaurant } from '@/components/site/data';
import { SiteMessage } from '@/components/site/SiteChrome';

type Params = { params: Promise<{ slug: string }> };

/**
 * Tenant site shell: {slug}.scanzaa.in is rewritten here by middleware.ts (opening /sites/… directly is a 404).
 * The restaurant's theme becomes CSS variables + fonts on <TenantRoot>; buttons follow its style and shine.
 * The navbar and footer belong to the (site) group below, so /kiosk can be a full-screen app.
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
      // A draft: saved in Scanzaa but not published yet.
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
  return (
    <TenantRoot theme={r.data.theme} className="relative flex min-h-dvh flex-col">
      {children}
    </TenantRoot>
  );
}
