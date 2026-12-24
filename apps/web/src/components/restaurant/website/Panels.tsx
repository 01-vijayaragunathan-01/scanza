'use client';

import { AlertTriangle, Check } from 'lucide-react';
import {
  checkThemeContrast,
  fontLabel,
  SITE_FONTS,
  readableTextOn,
  SITE_TEMPLATE_IDS,
  SITE_TEMPLATES,
  applySiteTemplate,
  type SiteContent,
  type TenantTheme,
} from '@scanzaa/shared';
import { FONT_STACK } from '@/components/tenant/fonts';
import { Button } from '@/components/ui/Button';
import { ColorPicker } from '@/components/ui/ColorPicker';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Switch } from '@/components/ui/Switch';
import { Textarea } from '@/components/ui/Textarea';
import { cn } from '@/lib/cn';
import { ImageField, OptionPicker } from './fields';

export type ThemeSetter = (update: (t: TenantTheme) => TenantTheme) => void;
type SiteTheme = TenantTheme & { site: SiteContent };

function Group({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4 border-b border-line pb-6 last:border-b-0">
      <div>
        <h3 className="font-heading text-base font-semibold text-ink">{title}</h3>
        {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
      </div>
      {children}
    </section>
  );
}

const COLOR_FIELDS: { key: keyof TenantTheme['colors']; label: string; hint: string }[] = [
  { key: 'primary', label: 'Primary', hint: 'Buttons and highlights' },
  { key: 'secondary', label: 'Secondary', hint: 'Hero gradient' },
  { key: 'accent', label: 'Accent', hint: 'Badges, stars, ornaments' },
  { key: 'background', label: 'Background', hint: 'Page background' },
  { key: 'surface', label: 'Surface', hint: 'Alternate sections, cards' },
  { key: 'text', label: 'Text', hint: 'Main text' },
  { key: 'mutedText', label: 'Muted text', hint: 'Descriptions' },
];

// ---------- Design ----------

export function DesignPanel({ theme, set }: { theme: SiteTheme; set: ThemeSetter }) {
  const warnings = checkThemeContrast(theme);
  const c = theme.colors;
  const contrastFor = (key: keyof TenantTheme['colors']) => {
    if (key === 'primary') return readableTextOn(c.primary);
    if (key === 'text' || key === 'mutedText') return c.background;
    if (key === 'background' || key === 'surface') return c.text;
    return undefined;
  };
  const setSite = (patch: Partial<SiteContent>) =>
    set((t) => ({ ...t, site: { ...(t as SiteTheme).site, ...patch } }));

  return (
    <div className="flex flex-col gap-6">
      <Group
        title="Template"
        description="A complete look: colours, fonts, buttons and section layouts. Your text and photos stay."
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {SITE_TEMPLATE_IDS.map((id) => {
            const t = SITE_TEMPLATES[id];
            const active = theme.site.template === id;
            return (
              <Button
                key={id}
                variant="outline"
                aria-pressed={active}
                onClick={() => set((th) => applySiteTemplate(th, id))}
                className={cn(
                  'h-auto flex-col items-stretch gap-2 rounded-xl p-3 text-left whitespace-normal',
                  active && 'border-brand-600 ring-1 ring-brand-600',
                )}
              >
                <span
                  aria-hidden
                  className="flex h-16 flex-col justify-end overflow-hidden rounded-lg p-2.5"
                  style={{ background: t.colors.background, color: t.colors.text }}
                >
                  <span
                    className="text-[0.95rem] leading-tight font-semibold"
                    style={{ fontFamily: FONT_STACK[t.font.heading] }}
                  >
                    {t.name}
                  </span>
                  <span className="mt-1.5 flex gap-1">
                    {(['primary', 'secondary', 'accent'] as const).map((k) => (
                      <span
                        key={k}
                        className="h-1.5 w-6 rounded-full"
                        style={{ background: t.colors[k] }}
                      />
                    ))}
                  </span>
                </span>
                <span className="flex items-center gap-1.5 font-medium text-ink">
                  {active && (
                    <Check className="size-4 text-brand-700 dark:text-brand-300" aria-hidden />
                  )}
                  {t.name}
                </span>
                <span className="text-xs font-normal text-muted">{t.description}</span>
              </Button>
            );
          })}
        </div>
      </Group>

      {warnings.length > 0 && (
        <div
          role="status"
          className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200"
        >
          <p className="flex items-center gap-2 font-medium">
            <AlertTriangle className="size-4 shrink-0" aria-hidden /> Some text may be hard to read
          </p>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-6">
            {warnings.map((w) => (
              <li key={w.pair}>{w.message}</li>
            ))}
          </ul>
        </div>
      )}

      <Group title="Colours">
        <div className="grid gap-4 sm:grid-cols-2">
          {COLOR_FIELDS.map((f) => (
            <ColorPicker
              key={f.key}
              label={f.label}
              hint={f.hint}
              value={c[f.key]}
              contrastWith={contrastFor(f.key)}
              onChange={(hex) => set((t) => ({ ...t, colors: { ...t.colors, [f.key]: hex } }))}
            />
          ))}
        </div>
      </Group>

      <Group title="Fonts & buttons">
        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Heading font"
            value={theme.font.heading}
            options={SITE_FONTS.map((f) => ({ value: f, label: fontLabel(f) }))}
            onChange={(e) =>
              set((t) => ({
                ...t,
                font: { ...t.font, heading: e.target.value as TenantTheme['font']['heading'] },
              }))
            }
          />
          <Select
            label="Body font"
            value={theme.font.body}
            options={SITE_FONTS.map((f) => ({ value: f, label: fontLabel(f) }))}
            onChange={(e) =>
              set((t) => ({
                ...t,
                font: { ...t.font, body: e.target.value as TenantTheme['font']['body'] },
              }))
            }
          />
          <Select
            label="Text size"
            value={theme.font.scale ?? 'md'}
            options={[
              { value: 'sm', label: 'Smaller' },
              { value: 'md', label: 'Normal' },
              { value: 'lg', label: 'Larger (easier to read)' },
            ]}
            onChange={(e) =>
              set((t) => ({
                ...t,
                font: { ...t.font, scale: e.target.value as 'sm' | 'md' | 'lg' },
              }))
            }
          />
          <Select
            label="Cards"
            value={theme.layout.cardStyle ?? 'outline'}
            options={[
              { value: 'outline', label: 'Thin outline' },
              { value: 'shadow', label: 'Soft shadow' },
              { value: 'flat', label: 'Flat (no border)' },
            ]}
            onChange={(e) =>
              set((t) => ({
                ...t,
                layout: {
                  ...t.layout,
                  cardStyle: e.target.value as 'outline' | 'flat' | 'shadow',
                },
              }))
            }
          />
          <Select
            label="Button corners"
            value={theme.button.radius}
            options={[
              { value: 'none', label: 'Square' },
              { value: 'sm', label: 'Slightly rounded' },
              { value: 'md', label: 'Rounded' },
              { value: 'lg', label: 'Very rounded' },
              { value: 'full', label: 'Pill' },
            ]}
            onChange={(e) =>
              set((t) => ({
                ...t,
                button: { ...t.button, radius: e.target.value as TenantTheme['button']['radius'] },
              }))
            }
          />
          <Select
            label="Button style"
            value={theme.button.style}
            options={[
              { value: 'solid', label: 'Solid' },
              { value: 'outline', label: 'Outline' },
              { value: 'soft', label: 'Soft' },
            ]}
            onChange={(e) =>
              set((t) => ({
                ...t,
                button: { ...t.button, style: e.target.value as TenantTheme['button']['style'] },
              }))
            }
          />
        </div>
        <Switch
          label="Shine on hover"
          checked={theme.button.shine}
          onCheckedChange={(shine) => set((t) => ({ ...t, button: { ...t.button, shine } }))}
        />
      </Group>

      <Group title="Section style" description="How section titles are decorated.">
        <OptionPicker
          legend="Titles"
          value={theme.site.decor}
          onChange={(decor) => setSite({ decor })}
          options={[
            { value: 'classic', label: 'Classic' },
            { value: 'elegant', label: 'Elegant' },
            { value: 'airy', label: 'Airy' },
            { value: 'bold', label: 'Bold' },
            { value: 'warm', label: 'Traditional' },
          ]}
        />
      </Group>

      <Group
        title="Home page"
        description="The hub is made for phones: logo, open now, rating, then big Menu and Feedback buttons."
      >
        <OptionPicker
          legend="Home page style"
          value={theme.layout.homeStyle ?? 'hub'}
          onChange={(homeStyle) => set((t) => ({ ...t, layout: { ...t.layout, homeStyle } }))}
          options={[
            { value: 'hub', label: 'Mobile hub' },
            { value: 'classic', label: 'Classic (big hero)' },
          ]}
        />
      </Group>

      <Group title="Menu page" description="The full menu guests browse and order from.">
        <OptionPicker
          legend="Dish layout"
          value={theme.layout.menuStyle}
          onChange={(menuStyle) => set((t) => ({ ...t, layout: { ...t.layout, menuStyle } }))}
          options={[
            { value: 'cards', label: 'Cards' },
            { value: 'grid', label: 'Photo grid' },
            { value: 'list', label: 'List' },
          ]}
        />
        <Switch
          label="Show a “Veg only” filter"
          checked={theme.layout.showVegFilter}
          onCheckedChange={(showVegFilter) =>
            set((t) => ({ ...t, layout: { ...t.layout, showVegFilter } }))
          }
        />
      </Group>
    </div>
  );
}

// ---------- Hero (pinned at the top of Sections) ----------

export function HeroForm({
  theme,
  set,
  restaurantId,
}: {
  theme: TenantTheme;
  set: ThemeSetter;
  restaurantId: string;
}) {
  const setHero = (patch: Partial<TenantTheme['hero']>) =>
    set((t) => ({ ...t, hero: { ...t.hero, ...patch } }));
  return (
    <>
      <OptionPicker
        legend="Layout"
        value={theme.layout.heroStyle}
        onChange={(heroStyle) => set((t) => ({ ...t, layout: { ...t.layout, heroStyle } }))}
        options={[
          { value: 'image', label: 'Full-screen photo' },
          { value: 'split', label: 'Text beside photo' },
          { value: 'minimal', label: 'Text only' },
        ]}
      />
      <Input
        label="Headline"
        maxLength={80}
        value={theme.hero.title}
        onChange={(e) => setHero({ title: e.target.value })}
      />
      <Textarea
        label="Tagline"
        rows={2}
        maxLength={200}
        value={theme.hero.subtitle}
        onChange={(e) => setHero({ subtitle: e.target.value })}
      />
      {theme.layout.heroStyle !== 'minimal' && (
        <ImageField
          restaurantId={restaurantId}
          label="Cover photo"
          hint="A wide, bright photo of your food or dining room. JPG, PNG or WebP, up to 2 MB."
          value={theme.hero.imageUrl}
          onChange={(url) =>
            set((t) => ({
              ...t,
              hero: {
                title: t.hero.title,
                subtitle: t.hero.subtitle,
                ...(url ? { imageUrl: url } : {}),
              },
            }))
          }
        />
      )}
    </>
  );
}

// ---------- Header & footer ----------

const SOCIAL_FIELDS: {
  key: keyof SiteContent['footer']['social'];
  label: string;
  placeholder: string;
}[] = [
  { key: 'instagram', label: 'Instagram', placeholder: 'https://instagram.com/yourplace' },
  { key: 'facebook', label: 'Facebook', placeholder: 'https://facebook.com/yourplace' },
  { key: 'youtube', label: 'YouTube', placeholder: 'https://youtube.com/@yourplace' },
  { key: 'x', label: 'X (Twitter)', placeholder: 'https://x.com/yourplace' },
  { key: 'google', label: 'Google reviews / Maps', placeholder: 'https://maps.app.goo.gl/…' },
];

/** "instagram.com/x" → "https://instagram.com/x" (the schema only accepts http(s) links). */
const withScheme = (v: string) => {
  const s = v.trim();
  return s && !/^https?:\/\//i.test(s) ? `https://${s}` : s;
};

export function ChromePanel({
  theme,
  set,
  restaurantId,
}: {
  theme: SiteTheme;
  set: ThemeSetter;
  restaurantId: string;
}) {
  const { navbar, footer } = theme.site;
  const setNavbar = (patch: Partial<SiteContent['navbar']>) =>
    set((t) => {
      const site = (t as SiteTheme).site;
      return { ...t, site: { ...site, navbar: { ...site.navbar, ...patch } } };
    });
  const setFooter = (patch: Partial<SiteContent['footer']>) =>
    set((t) => {
      const site = (t as SiteTheme).site;
      return { ...t, site: { ...site, footer: { ...site.footer, ...patch } } };
    });
  const setSocial = (key: keyof SiteContent['footer']['social'], value: string) =>
    setFooter({ social: { ...footer.social, [key]: value } });

  return (
    <div className="flex flex-col gap-6">
      <Group title="Logo">
        <ImageField
          restaurantId={restaurantId}
          label="Logo"
          aspect="square"
          hint="Square works best. Without one, your initial is shown."
          value={theme.logoUrl}
          onChange={(url) =>
            set((t) => {
              const next = { ...t };
              delete next.logoUrl;
              return url ? { ...next, logoUrl: url } : next;
            })
          }
        />
      </Group>

      <Group title="Navigation bar">
        <OptionPicker
          legend="Style"
          value={navbar.variant}
          onChange={(variant) => setNavbar({ variant })}
          options={[
            { value: 'solid', label: 'Solid' },
            { value: 'transparent', label: 'Over the cover photo' },
            { value: 'centered', label: 'Centred logo' },
          ]}
        />
        {navbar.variant === 'transparent' && theme.layout.heroStyle !== 'image' && (
          <p className="text-sm text-muted">
            Shown solid: the bar only floats over a full-screen cover photo (Sections → Cover).
          </p>
        )}
        <Switch
          label="Show links to sections"
          description="Menu, About, Gallery… (only sections that are shown)"
          checked={navbar.showLinks}
          onCheckedChange={(showLinks) => setNavbar({ showLinks })}
        />
        <Input
          label="Button text"
          maxLength={30}
          value={navbar.ctaLabel}
          hint="Opens the menu. Leave empty for no button."
          onChange={(e) => setNavbar({ ctaLabel: e.target.value })}
        />
      </Group>

      <Group title="Footer">
        <OptionPicker
          legend="Style"
          value={footer.variant}
          onChange={(variant) => setFooter({ variant })}
          options={[
            { value: 'columns', label: 'Columns' },
            { value: 'simple', label: 'Simple' },
          ]}
        />
        <Textarea
          label="Tagline"
          rows={2}
          maxLength={200}
          value={footer.tagline}
          onChange={(e) => setFooter({ tagline: e.target.value })}
        />
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-1 text-sm font-medium text-ink">Social links</legend>
          {SOCIAL_FIELDS.map((f) => (
            <Input
              key={f.key}
              label={f.label}
              type="url"
              inputMode="url"
              placeholder={f.placeholder}
              maxLength={500}
              value={footer.social[f.key] ?? ''}
              onChange={(e) => setSocial(f.key, e.target.value)}
              onBlur={(e) => setSocial(f.key, withScheme(e.target.value))}
            />
          ))}
        </fieldset>
      </Group>
    </div>
  );
}
