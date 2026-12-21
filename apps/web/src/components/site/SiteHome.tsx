import type { ReactNode } from 'react';
import {
  sectionHasContent,
  siteOf,
  type PublicMenuDishDto,
  type SiteContent,
  type SiteSection,
  type TenantTheme,
} from '@scanzaa/shared';
import { TenantHero } from '@/components/tenant/TenantHero';
import { AboutSection } from './sections/AboutSection';
import { DetailsSection } from './sections/DetailsSection';
import { GallerySection } from './sections/GallerySection';
import { MenuSection, pickDishes } from './sections/MenuSection';
import { headingAlign, type SectionTone } from './sections/parts';
import { ReviewsSection } from './sections/ReviewsSection';
import { VisitSection } from './sections/VisitSection';
import type { NavLink } from './SiteNavbar';

export type SiteInfo = {
  name: string;
  address: string | null;
  phone: string | null;
  logoUrl: string | null;
  currency: string;
};

/** Sections that are switched on and have something to show, in order. */
export function visibleSections(
  site: SiteContent,
  info: Pick<SiteInfo, 'address' | 'phone'>,
  dishCount: number,
): SiteSection[] {
  const ctx = { dishes: dishCount, hasContact: !!(info.address || info.phone) };
  return site.sections.filter((s) => s.enabled && sectionHasContent(s, ctx));
}

const LINK_LABEL: Partial<Record<SiteSection['type'], string>> = {
  about: 'About',
  gallery: 'Gallery',
  reviews: 'Reviews',
  visit: 'Visit',
};

/** Navbar / footer links: Menu page, then the home page sections that are shown. */
export function siteLinks(site: SiteContent, info: Pick<SiteInfo, 'address' | 'phone'>): NavLink[] {
  // The menu section's visibility depends on dishes, which the layout doesn't load: the Menu page link covers it.
  const sections = visibleSections(site, info, 1);
  return [
    { label: 'Menu', href: '/menu' },
    { label: 'Feedback', href: '/feedback' },
    ...sections.flatMap((s) => {
      const label = LINK_LABEL[s.type];
      return label ? [{ label, anchor: s.type }] : [];
    }),
  ];
}

/** "North Indian · ₹₹" from the details section, for the hero. */
export function heroEyebrow(site: SiteContent): string | undefined {
  const d = site.sections.find((s) => s.type === 'details');
  if (!d || d.type !== 'details' || !d.enabled) return undefined;
  return [d.cuisine, d.priceRange].filter(Boolean).join(' · ') || undefined;
}

/**
 * The website home page: hero, then each visible section with alternating backgrounds. Shared by the live site
 * (server-rendered) and the website editor's live preview.
 */
export function SiteHome({
  theme,
  info,
  dishes,
  primaryAction,
  menuHref,
}: {
  theme: TenantTheme;
  info: SiteInfo;
  /** Every dish of the menu (the menu section picks from them). */
  dishes: PublicMenuDishDto[];
  primaryAction: ReactNode;
  menuHref: string;
}) {
  const site = siteOf(theme);
  const sections = visibleSections(site, info, dishes.length);
  const decor = site.decor;
  const showVisit = sections.some((s) => s.type === 'visit');
  const center = headingAlign(decor) === 'center' && theme.layout.heroStyle === 'image';
  const onPhoto = theme.layout.heroStyle === 'image';

  let n = 0;
  const tone = (): SectionTone => (n++ % 2 === 0 ? 'bg' : 'surface');

  return (
    <>
      <TenantHero
        hero={theme.hero}
        heroStyle={theme.layout.heroStyle}
        eyebrow={heroEyebrow(site)}
        align={center ? 'center' : 'left'}
        tall
        action={primaryAction}
        secondaryAction={
          showVisit ? (
            <a
              href="#visit"
              className={
                onPhoto
                  ? 'inline-flex h-12 items-center rounded-(--t-radius) border-2 border-white/80 px-6 text-base font-semibold text-white transition-colors hover:bg-white/15 motion-reduce:transition-none'
                  : 'inline-flex h-12 items-center rounded-(--t-radius) border-2 border-(--t-line) px-6 text-base font-semibold transition-colors hover:bg-(--t-primary-soft) motion-reduce:transition-none'
              }
            >
              Find us
            </a>
          ) : undefined
        }
      />
      {sections.map((s) => {
        switch (s.type) {
          case 'details':
            // The strip sits right under the hero on the page colour; it doesn't take a turn in the rhythm.
            return (
              <DetailsSection
                key={s.type}
                section={s}
                decor={decor}
                tone={s.variant === 'strip' ? 'bg' : tone()}
              />
            );
          case 'menu':
            return (
              <MenuSection
                key={s.type}
                section={s}
                dishes={pickDishes(dishes, s)}
                currency={info.currency}
                decor={decor}
                tone={tone()}
                menuHref={menuHref}
              />
            );
          case 'about':
            return <AboutSection key={s.type} section={s} decor={decor} tone={tone()} />;
          case 'gallery':
            return <GallerySection key={s.type} section={s} decor={decor} tone={tone()} />;
          case 'reviews':
            return <ReviewsSection key={s.type} section={s} decor={decor} tone={tone()} />;
          case 'visit':
            return (
              <VisitSection
                key={s.type}
                section={s}
                decor={decor}
                tone={tone()}
                name={info.name}
                address={info.address}
                phone={info.phone}
              />
            );
        }
      })}
    </>
  );
}
