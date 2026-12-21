'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ExternalLink, Eye, EyeOff, Monitor, Smartphone } from 'lucide-react';
import {
  type OfferDto,
  sectionHasContent,
  siteOf,
  tenantThemeSchema,
  type DishDto,
  type PublicMenuDishDto,
  type RestaurantDetailDto,
  type SiteContent,
  type SiteSection,
  type SiteSectionType,
  type TenantTheme,
  type ThemeUpdateResult,
} from '@scanzaa/shared';
import { stableJson } from '@/components/restaurant-wizard/model';
import { SortableList } from '@/components/restaurant/SortableList';
import { SiteFooter } from '@/components/site/SiteChrome';
import { SiteHome, siteLinks } from '@/components/site/SiteHome';
import { SiteNavbar, UNDER_NAVBAR } from '@/components/site/SiteNavbar';
import { ScaledFrame } from '@/components/tenant/TenantPreview';
import { TenantRoot } from '@/components/tenant/TenantRoot';
import { Button } from '@/components/ui/Button';
import { Switch } from '@/components/ui/Switch';
import { Tabs } from '@/components/ui/Tabs';
import { ApiError, apiGet, apiGetPage, apiPatch } from '@/lib/api';
import { cn } from '@/lib/cn';
import { toast } from '@/lib/toast';
import { SectionCard } from './fields';
import { ChromePanel, DesignPanel, HeroForm, type ThemeSetter } from './Panels';
import { SectionForm } from './SectionForms';

type SiteTheme = TenantTheme & { site: SiteContent };

export const SECTION_LABEL: Record<SiteSectionType, string> = {
  details: 'Restaurant details',
  menu: 'Menu highlights',
  offers: 'Offers (from the Offers page)',
  about: 'About / our story',
  gallery: 'Photo gallery',
  reviews: 'Reviews',
  feedback: 'Feedback invitation',
  visit: 'Hours, location & contact',
};
/** Where each section sits in the preview (for "scroll to what I'm editing"). */
const ANCHOR: Record<SiteSectionType, string> = {
  details: 'details',
  menu: 'menu-highlights',
  offers: 'offers',
  about: 'about',
  gallery: 'gallery',
  reviews: 'reviews',
  feedback: 'feedback',
  visit: 'visit',
};
const HERO = 'hero';

const withSite = (theme: TenantTheme, logoUrl: string | null): SiteTheme => {
  const logo = theme.logoUrl ?? logoUrl ?? undefined;
  return { ...theme, ...(logo ? { logoUrl: logo } : {}), site: siteOf(theme) };
};

/** "site.sections.3.items.0.text" → "Reviews: …" so the user knows where to look. */
function describeIssue(theme: SiteTheme, path: PropertyKey[], message: string): string {
  if (path[0] === 'site' && path[1] === 'sections' && typeof path[2] === 'number') {
    const s = theme.site.sections[path[2]];
    if (s) return `${SECTION_LABEL[s.type]}: ${message}`;
  }
  if (path[0] === 'site' && path[1] === 'footer') return `Footer: ${message}`;
  if (path[0] === 'site' && path[1] === 'navbar') return `Navigation bar: ${message}`;
  if (path[0] === 'hero') return `Cover: ${message}`;
  return message;
}

/**
 * Website editor (owner and the Scanzaa team): template and design, the sections of the home page (order, on/off,
 * content, photos) and the header and footer, with a live preview built from the real site components.
 * Saving sends the whole theme (PATCH /restaurants/:id/theme) and, if the logo changed, the restaurant's logo.
 */
export function WebsiteEditor({ restaurant }: { restaurant: RestaurantDetailDto }) {
  const rid = restaurant.id;
  const [savedLogo, setSavedLogo] = useState(restaurant.logoUrl);
  const [baseline, setBaseline] = useState<SiteTheme>(() =>
    withSite(restaurant.theme, restaurant.logoUrl),
  );
  const [theme, setTheme] = useState<SiteTheme>(baseline);
  const [tab, setTab] = useState('sections');
  const [open, setOpen] = useState<string | null>(HERO);
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [saving, setSaving] = useState(false);
  const [issues, setIssues] = useState<string[]>([]);
  // The preview fills the window height (below the page header and its toolbar).
  const [frameHeight, setFrameHeight] = useState(640);
  useEffect(() => {
    const fit = () => setFrameHeight(Math.max(420, Math.min(1000, window.innerHeight - 170)));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  const dirty = stableJson(theme) !== stableJson(baseline);
  const set: ThemeSetter = useCallback((update) => setTheme((t) => update(t) as SiteTheme), []);
  const setSection = (next: SiteSection) =>
    set((t) => {
      const site = (t as SiteTheme).site;
      return {
        ...t,
        site: { ...site, sections: site.sections.map((s) => (s.type === next.type ? next : s)) },
      };
    });

  useEffect(() => {
    if (!dirty || saving) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty, saving]);

  // Offers for the offers section preview (the Offers page's list).
  const offersQuery = useQuery({
    queryKey: ['r', rid, 'offers'],
    queryFn: () => apiGet<OfferDto[]>(`/restaurants/${rid}/offers`),
    staleTime: 60_000,
  });
  // Dishes for the menu section preview (photos, names, prices come from the menu).
  const dishesQuery = useQuery({
    queryKey: ['restaurants', rid, 'website-dishes'],
    queryFn: () =>
      apiGetPage<DishDto>(`/restaurants/${rid}/dishes`, { params: { page: 1, limit: 100 } }),
    staleTime: 60_000,
  });
  const dishes: PublicMenuDishDto[] = useMemo(
    () =>
      // A full dish is a menu dish with two extra fields (category, order): it fits as it is.
      dishesQuery.data?.data ?? [],
    [dishesQuery.data],
  );
  const info = {
    name: restaurant.name,
    address: restaurant.address,
    phone: restaurant.phone,
    logoUrl: theme.logoUrl ?? null,
    currency: restaurant.currency,
    // Prompt 34: the hub and the offers / feedback sections preview with real data.
    offers: (offersQuery.data ?? []).filter((o) => o.isActive),
    rating: null,
    categoryCount: new Set(dishesQuery.data?.data.map((d) => d.categoryId)).size,
  };
  const ctx = {
    dishes: dishes.length,
    hasContact: !!(restaurant.address || restaurant.phone),
    offers: info.offers.length,
  };

  const save = async () => {
    const parsed = tenantThemeSchema.safeParse(theme);
    if (!parsed.success) {
      const list = parsed.error.issues.map((i) => describeIssue(theme, i.path, i.message));
      setIssues([...new Set(list)]);
      toast.error('Some fields need fixing before you can save.');
      return;
    }
    setIssues([]);
    setSaving(true);
    try {
      const logo = theme.logoUrl ?? null;
      if (logo !== savedLogo) {
        await apiPatch<RestaurantDetailDto>(`/restaurants/${rid}`, { logoUrl: logo });
        setSavedLogo(logo);
      }
      const res = await apiPatch<ThemeUpdateResult>(`/restaurants/${rid}/theme`, parsed.data);
      const fresh = withSite(res.restaurant.theme, res.restaurant.logoUrl);
      setBaseline(fresh);
      setTheme(fresh);
      toast.success(
        res.warnings.length
          ? `Website saved · ${res.warnings.length} colour contrast warning${res.warnings.length === 1 ? '' : 's'}`
          : restaurant.status === 'ACTIVE'
            ? 'Website saved · it’s live'
            : 'Website saved',
      );
    } catch (err) {
      // The API's validation details point at the field (site.sections.2.body…): list them like ours.
      if (
        err instanceof ApiError &&
        err.code === 'VALIDATION_ERROR' &&
        Array.isArray(err.details)
      ) {
        const details = err.details as { path?: string; message?: string }[];
        setIssues([
          ...new Set(
            details.map((d) =>
              describeIssue(
                theme,
                (d.path ?? '').split('.').map((p) => (/^\d+$/.test(p) ? Number(p) : p)),
                d.message ?? 'Invalid value',
              ),
            ),
          ),
        ]);
        toast.error('Some fields need fixing before you can save.');
      } else {
        toast.error(err);
      }
    } finally {
      setSaving(false);
    }
  };

  // ---------- preview scrolling to what's being edited ----------
  const previewBox = useRef<HTMLDivElement>(null);
  const scrollPreviewTo = useCallback((key: string | null) => {
    const box = previewBox.current;
    const scroller = box?.querySelector<HTMLElement>('[role="region"]');
    if (!box || !scroller || !key) return;
    const anchor =
      key === HERO ? null : box.querySelector<HTMLElement>(`#${ANCHOR[key as SiteSectionType]}`);
    const scale = scroller.getBoundingClientRect().width / scroller.offsetWidth || 1;
    const top = anchor
      ? (anchor.getBoundingClientRect().top - scroller.getBoundingClientRect().top) / scale +
        scroller.scrollTop -
        72
      : 0;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    scroller.scrollTo({ top: Math.max(0, top), behavior: reduce ? 'auto' : 'smooth' });
  }, []);
  const toggle = (key: string) => {
    const next = open === key ? null : key;
    setOpen(next);
    if (next) requestAnimationFrame(() => scrollPreviewTo(next));
  };

  const sectionsPanel = (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">
        Drag to reorder. Sections without content (no photos, no story…) stay hidden on the site.
      </p>
      <SectionCard
        title="Cover"
        summary={theme.hero.title || 'Headline, tagline and photo'}
        open={open === HERO}
        onToggle={() => toggle(HERO)}
      >
        <HeroForm theme={theme} set={set} restaurantId={rid} />
      </SectionCard>
      <SortableList
        label="Website sections"
        items={theme.site.sections}
        getId={(s) => s.type}
        getLabel={(s) => SECTION_LABEL[s.type]}
        onReorder={(ids) =>
          set((t) => {
            const site = (t as SiteTheme).site;
            const byType = new Map(site.sections.map((s) => [s.type, s]));
            return {
              ...t,
              site: {
                ...site,
                sections: ids.map((id) => byType.get(id as SiteSectionType)!).filter(Boolean),
              },
            };
          })
        }
        className="flex flex-col gap-3"
        renderItem={(s, { handle }) => {
          const empty = !sectionHasContent(s, ctx);
          return (
            <SectionCard
              title={SECTION_LABEL[s.type]}
              summary={
                !s.enabled
                  ? 'Hidden'
                  : empty
                    ? 'Hidden until you add content'
                    : s.title || undefined
              }
              open={open === s.type}
              onToggle={() => toggle(s.type)}
              leading={handle}
              muted={!s.enabled || empty}
              trailing={
                <Switch
                  size="sm"
                  label={<span className="sr-only">Show {SECTION_LABEL[s.type]}</span>}
                  checked={s.enabled}
                  onCheckedChange={(enabled) => setSection({ ...s, enabled })}
                />
              }
            >
              <SectionForm section={s} onChange={setSection} restaurantId={rid} />
            </SectionCard>
          );
        }}
      />
    </div>
  );

  const links = siteLinks(theme.site, info);
  const visit = theme.site.sections.find((s) => s.type === 'visit');

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(22rem,30rem)_1fr]">
      <div className="min-w-0 rounded-2xl border border-line bg-card p-4 shadow-card sm:p-5">
        <Tabs
          label="Website editor"
          value={tab}
          onValueChange={setTab}
          items={[
            { id: 'sections', label: 'Sections', content: sectionsPanel },
            { id: 'design', label: 'Design', content: <DesignPanel theme={theme} set={set} /> },
            {
              id: 'chrome',
              label: 'Header & footer',
              content: <ChromePanel theme={theme} set={set} restaurantId={rid} />,
            },
          ]}
        />
      </div>

      <div className="min-w-0 xl:sticky xl:top-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div
            role="group"
            aria-label="Preview size"
            className="inline-flex rounded-lg border border-line bg-card p-0.5"
          >
            {(
              [
                ['desktop', 'Desktop', Monitor],
                ['mobile', 'Phone', Smartphone],
              ] as const
            ).map(([id, label, Icon]) => (
              <Button
                key={id}
                variant={device === id ? 'secondary' : 'ghost'}
                size="sm"
                aria-pressed={device === id}
                leftIcon={<Icon />}
                onClick={() => setDevice(id)}
              >
                {label}
              </Button>
            ))}
          </div>
          {restaurant.status === 'ACTIVE' ? (
            <Button variant="outline" size="sm" asChild rightIcon={<ExternalLink />}>
              <a href={restaurant.siteUrl} target="_blank" rel="noopener noreferrer">
                Open live site
              </a>
            </Button>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-sm text-muted">
              <EyeOff className="size-4" aria-hidden /> Not live yet: publish it from Settings
            </span>
          )}
        </div>
        <div ref={previewBox}>
          <ScaledFrame
            width={device === 'desktop' ? 1280 : 390}
            maxHeight={860}
            visibleHeight={frameHeight}
          >
            <TenantRoot theme={theme} className="relative flex min-h-full flex-col">
              <SiteNavbar
                home
                name={restaurant.name}
                logoUrl={theme.logoUrl}
                navbar={theme.site.navbar}
                links={links}
                photoHero={theme.layout.heroStyle === 'image'}
                ctaHref="#"
              />
              <main className={cn('flex-1', UNDER_NAVBAR)}>
                <SiteHome
                  theme={theme}
                  info={info}
                  dishes={dishes}
                  menuHref="#"
                  primaryAction={
                    <span className="t-btn btn-shine h-12 px-6 text-base">See the menu</span>
                  }
                />
              </main>
              <SiteFooter
                home
                info={{
                  ...info,
                  email: visit?.type === 'visit' ? visit.email : undefined,
                  hours: visit?.type === 'visit' && visit.enabled ? visit.hours : undefined,
                }}
                footer={theme.site.footer}
                links={links}
              />
            </TenantRoot>
          </ScaledFrame>
        </div>
        <p className="mt-2 flex items-center gap-1.5 text-xs text-muted">
          <Eye className="size-3.5" aria-hidden /> Preview of your home page. Scroll inside it.
        </p>
      </div>

      {(dirty || issues.length > 0) && (
        <div className="sticky bottom-4 z-20 xl:col-span-2">
          <div
            role="region"
            aria-label="Unsaved changes"
            className="mx-auto flex max-w-3xl flex-col gap-3 rounded-2xl border border-line bg-card p-3 shadow-pop sm:flex-row sm:items-center sm:justify-between sm:pl-5"
          >
            <div className="text-sm">
              <p className="font-medium text-ink">
                {dirty ? 'You have unsaved changes' : 'Nothing to save'}
              </p>
              {issues.length > 0 ? (
                <ul className="mt-1 list-disc pl-5 text-danger">
                  {issues.slice(0, 4).map((i) => (
                    <li key={i}>{i}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted">
                  {restaurant.status === 'ACTIVE'
                    ? 'Saving updates your live site.'
                    : 'Saved changes show once the site is published.'}
                </p>
              )}
            </div>
            <div className="flex shrink-0 gap-2">
              <Button
                variant="ghost"
                disabled={saving || !dirty}
                onClick={() => {
                  setTheme(baseline);
                  setIssues([]);
                }}
              >
                Discard
              </Button>
              <Button loading={saving} disabled={!dirty} onClick={() => void save()}>
                Save website
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
