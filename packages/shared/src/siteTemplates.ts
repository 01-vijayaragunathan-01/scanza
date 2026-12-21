import {
  defaultSection,
  defaultSite,
  SITE_SECTION_TYPES,
  type SiteContent,
  type SiteSection,
  type SiteTemplateId,
} from './site';
import type { TenantTheme } from './theme';

/**
 * Ready-made website designs. Applying one changes how the site looks (colours, fonts, buttons, layouts,
 * section variants) and keeps everything the restaurant wrote or uploaded (hero text, logo, photos, reviews…).
 */
type SectionVariants = {
  [K in SiteSection['type']]: Extract<SiteSection, { type: K }>['variant'];
};

export type SiteTemplate = {
  id: SiteTemplateId;
  name: string;
  description: string;
  colors: TenantTheme['colors'];
  button: TenantTheme['button'];
  font: TenantTheme['font'];
  layout: Pick<TenantTheme['layout'], 'menuStyle' | 'heroStyle'>;
  decor: SiteContent['decor'];
  navbar: SiteContent['navbar']['variant'];
  footer: SiteContent['footer']['variant'];
  sections: SectionVariants;
};

export const SITE_TEMPLATES: Record<SiteTemplateId, SiteTemplate> = {
  'fine-dining': {
    id: 'fine-dining',
    name: 'Fine dining',
    description: 'Dark and elegant, gold accents, serif headings, big photography.',
    colors: {
      primary: '#C9A45C',
      secondary: '#8C6D3F',
      accent: '#E8D5A8',
      background: '#0F0E0C',
      surface: '#1A1815',
      text: '#F5F1E8',
      mutedText: '#B9B0A0',
    },
    button: { radius: 'none', style: 'outline', shine: false },
    font: { heading: 'Cormorant Garamond', body: 'Lato' },
    layout: { menuStyle: 'list', heroStyle: 'image' },
    decor: 'elegant',
    navbar: 'transparent',
    footer: 'columns',
    sections: {
      details: 'strip',
      menu: 'list',
      about: 'image-left',
      gallery: 'masonry',
      reviews: 'quote',
      offers: 'cards',
      feedback: 'card',
      visit: 'split',
    },
  },
  'modern-cafe': {
    id: 'modern-cafe',
    name: 'Modern cafe',
    description: 'Light and airy, soft colours, rounded shapes.',
    colors: {
      primary: '#8A5A3B',
      secondary: '#C49A6C',
      accent: '#E9C46A',
      background: '#FFFCF8',
      surface: '#F5EEE6',
      text: '#2B2420',
      mutedText: '#6B5E55',
    },
    button: { radius: 'full', style: 'solid', shine: true },
    font: { heading: 'Poppins', body: 'Open Sans' },
    layout: { menuStyle: 'grid', heroStyle: 'split' },
    decor: 'airy',
    navbar: 'centered',
    footer: 'simple',
    sections: {
      details: 'cards',
      menu: 'grid',
      about: 'image-right',
      gallery: 'grid',
      reviews: 'cards',
      offers: 'cards',
      feedback: 'card',
      visit: 'stacked',
    },
  },
  'street-food': {
    id: 'street-food',
    name: 'Street food',
    description: 'Bold and punchy: vivid colours, big condensed type.',
    colors: {
      primary: '#D62828',
      secondary: '#1D3557',
      accent: '#FFB703',
      background: '#FFF8E7',
      surface: '#FFFFFF',
      text: '#141414',
      mutedText: '#4A4A4A',
    },
    button: { radius: 'md', style: 'solid', shine: true },
    font: { heading: 'Oswald', body: 'Inter' },
    layout: { menuStyle: 'grid', heroStyle: 'image' },
    decor: 'bold',
    navbar: 'solid',
    footer: 'columns',
    sections: {
      details: 'cards',
      menu: 'carousel',
      about: 'centered',
      gallery: 'carousel',
      reviews: 'carousel',
      offers: 'cards',
      feedback: 'card',
      visit: 'split',
    },
  },
  traditional: {
    id: 'traditional',
    name: 'Traditional Indian',
    description: 'Warm saffron and maroon, classic serif, ornamental details.',
    colors: {
      primary: '#9A3412',
      secondary: '#7C2D12',
      accent: '#CA8A04',
      background: '#FFF7ED',
      surface: '#FDEBD3',
      text: '#3B1F0E',
      mutedText: '#6B4A33',
    },
    button: { radius: 'lg', style: 'solid', shine: true },
    font: { heading: 'Playfair Display', body: 'Lato' },
    layout: { menuStyle: 'cards', heroStyle: 'image' },
    decor: 'warm',
    navbar: 'centered',
    footer: 'columns',
    sections: {
      details: 'strip',
      menu: 'grid',
      about: 'image-left',
      gallery: 'grid',
      reviews: 'cards',
      offers: 'cards',
      feedback: 'card',
      visit: 'stacked',
    },
  },
};

/** The site content of a theme, or the defaults when it has none yet. */
export function siteOf(theme: TenantTheme): SiteContent {
  const site = theme.site ?? defaultSite();
  // Sites saved before a section type existed (Prompt 34 added offers and feedback) get it switched off, so the
  // editor can offer it and the live site doesn't change by itself.
  const have = new Set(site.sections.map((s) => s.type));
  const missing = SITE_SECTION_TYPES.filter((t) => !have.has(t));
  if (missing.length === 0) return site;
  return {
    ...site,
    sections: [...site.sections, ...missing.map((t) => ({ ...defaultSection(t), enabled: false }))],
  };
}

/** Apply a template's look to a theme, keeping all content. */
export function applySiteTemplate(theme: TenantTheme, id: SiteTemplateId): TenantTheme {
  const t = SITE_TEMPLATES[id];
  const site = siteOf(theme);
  return {
    ...theme,
    colors: { ...t.colors },
    button: { ...t.button },
    font: { ...t.font },
    layout: { ...theme.layout, ...t.layout },
    site: {
      ...site,
      template: id,
      decor: t.decor,
      navbar: { ...site.navbar, variant: t.navbar },
      footer: { ...site.footer, variant: t.footer },
      sections: site.sections.map((s) => ({ ...s, variant: t.sections[s.type] }) as SiteSection),
    },
  };
}
