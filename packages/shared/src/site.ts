import { z } from 'zod';

/**
 * Tenant website content and layout (the section editor). Stored in `Restaurant.theme.site`; a theme without it
 * renders `defaultSite()`. The hero stays in `theme.hero` and is always first; the sections below it can be
 * switched off, reordered and given a layout variant each.
 */

// Browsers' URL parsers accept a few things Node's refuses (e.g. spaces), so spaces are refused up front.
const httpUrl = z
  .url({ protocol: /^https?$/, error: 'Use an http(s) URL' })
  .max(500)
  .refine((v) => !/\s/.test(v), 'Use an http(s) URL without spaces');
const text = (max: number) => z.string().trim().max(max);
const optionalUrl = z.union([httpUrl, z.literal('')]).optional();

export const SITE_DECORS = ['classic', 'elegant', 'airy', 'bold', 'warm'] as const;
export type SiteDecor = (typeof SITE_DECORS)[number];

/** Restaurant highlights shown in the details section (labels and icons live in the web app). */
export const SITE_HIGHLIGHTS = [
  'pure-veg',
  'family-friendly',
  'air-conditioned',
  'outdoor-seating',
  'free-wifi',
  'parking',
  'takeaway',
  'home-delivery',
  'live-music',
  'private-dining',
  'wheelchair-access',
  'card-upi',
] as const;
export type SiteHighlight = (typeof SITE_HIGHLIGHTS)[number];

export const PRICE_RANGES = ['', '₹', '₹₹', '₹₹₹', '₹₹₹₹'] as const;

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM (24-hour)');
export const openingDaySchema = z.object({ closed: z.boolean(), open: time, close: time });
export type OpeningDay = z.infer<typeof openingDaySchema>;
/** Monday first. `close` earlier than `open` means after midnight. */
export const WEEK_DAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;

const base = {
  enabled: z.boolean(),
  title: text(80),
  subtitle: text(200),
};

export const detailsSectionSchema = z.object({
  ...base,
  type: z.literal('details'),
  variant: z.enum(['strip', 'cards']),
  cuisine: text(80),
  priceRange: z.enum(PRICE_RANGES),
  highlights: z.array(z.enum(SITE_HIGHLIGHTS)).max(SITE_HIGHLIGHTS.length),
});

export const menuSectionSchema = z.object({
  ...base,
  type: z.literal('menu'),
  variant: z.enum(['grid', 'carousel', 'list']),
  /** featured = dishes marked "featured" (falls back to the first dishes); all = first dishes of the menu. */
  source: z.enum(['featured', 'all']),
  limit: z.number().int().min(3).max(12),
});

export const aboutSectionSchema = z.object({
  ...base,
  type: z.literal('about'),
  variant: z.enum(['image-left', 'image-right', 'centered']),
  body: text(2000),
  imageUrl: optionalUrl,
  signatureName: text(60),
  signatureRole: text(60),
});

export const galleryImageSchema = z.object({ url: httpUrl, alt: text(120) });
export const gallerySectionSchema = z.object({
  ...base,
  type: z.literal('gallery'),
  variant: z.enum(['grid', 'masonry', 'carousel']),
  images: z.array(galleryImageSchema).max(24),
});

export const reviewSchema = z.object({
  name: z.string().trim().min(1, 'Add the guest’s name').max(60),
  text: z.string().trim().min(1, 'Add what they said').max(400),
  rating: z.number().int().min(1).max(5),
  source: text(40),
});
export type SiteReview = z.infer<typeof reviewSchema>;
export const reviewsSectionSchema = z.object({
  ...base,
  type: z.literal('reviews'),
  variant: z.enum(['cards', 'carousel', 'quote']),
  items: z.array(reviewSchema).max(12),
});

export const visitSectionSchema = z.object({
  ...base,
  type: z.literal('visit'),
  variant: z.enum(['split', 'stacked']),
  /** Seven days, Monday first. Absent = hours not shown. */
  hours: z.array(openingDaySchema).length(7).optional(),
  showMap: z.boolean(),
  /** What the map searches for; empty = the restaurant's address. */
  mapQuery: text(200),
  email: z.union([z.email(), z.literal('')]),
  /** Digits with country code, e.g. 919876543210. Empty = no WhatsApp button. */
  whatsapp: z.union([
    z.string().regex(/^\d{8,15}$/, 'Digits only, with country code'),
    z.literal(''),
  ]),
});

/** Prompt 34: the offers running today (from the Offers page). */
export const offersSectionSchema = z.object({
  ...base,
  type: z.literal('offers'),
  variant: z.enum(['cards', 'strip']),
});
/** Prompt 34: an invitation to leave feedback, with the guest rating when there is one. */
export const feedbackSectionSchema = z.object({
  ...base,
  type: z.literal('feedback'),
  variant: z.enum(['card', 'banner']),
});

export const siteSectionSchema = z.discriminatedUnion('type', [
  detailsSectionSchema,
  menuSectionSchema,
  offersSectionSchema,
  aboutSectionSchema,
  gallerySectionSchema,
  reviewsSectionSchema,
  feedbackSectionSchema,
  visitSectionSchema,
]);
export type SiteSection = z.infer<typeof siteSectionSchema>;
export type SiteSectionType = SiteSection['type'];
export type SiteSectionOf<T extends SiteSectionType> = Extract<SiteSection, { type: T }>;
export const SITE_SECTION_TYPES: readonly SiteSectionType[] = [
  'details',
  'menu',
  'offers',
  'about',
  'gallery',
  'reviews',
  'feedback',
  'visit',
];

export const siteNavbarSchema = z.object({
  variant: z.enum(['solid', 'transparent', 'centered']),
  showLinks: z.boolean(),
  ctaLabel: text(30),
});

export const siteFooterSchema = z.object({
  variant: z.enum(['simple', 'columns']),
  tagline: text(200),
  social: z.object({
    instagram: optionalUrl,
    facebook: optionalUrl,
    youtube: optionalUrl,
    x: optionalUrl,
    google: optionalUrl,
  }),
});

export const SITE_TEMPLATE_IDS = [
  'fine-dining',
  'modern-cafe',
  'street-food',
  'traditional',
] as const;
export type SiteTemplateId = (typeof SITE_TEMPLATE_IDS)[number];

export const siteSchema = z.object({
  template: z.enum(SITE_TEMPLATE_IDS).optional(),
  decor: z.enum(SITE_DECORS),
  navbar: siteNavbarSchema,
  sections: z
    .array(siteSectionSchema)
    .max(SITE_SECTION_TYPES.length)
    .refine((s) => new Set(s.map((x) => x.type)).size === s.length, 'Each section can appear once'),
  footer: siteFooterSchema,
});
export type SiteContent = z.infer<typeof siteSchema>;

/** Default content for each section (switched on: details, menu, about, visit). */
export function defaultSection<T extends SiteSectionType>(type: T): SiteSectionOf<T> {
  const sections: { [K in SiteSectionType]: SiteSectionOf<K> } = {
    details: {
      type: 'details',
      enabled: true,
      title: '',
      subtitle: '',
      variant: 'strip',
      cuisine: '',
      priceRange: '',
      highlights: [],
    },
    menu: {
      type: 'menu',
      enabled: true,
      title: 'Our signature dishes',
      subtitle: 'A few favourites from the kitchen.',
      variant: 'grid',
      source: 'featured',
      limit: 6,
    },
    about: {
      type: 'about',
      enabled: true,
      title: 'Our story',
      subtitle: '',
      variant: 'image-left',
      body: '',
      imageUrl: '',
      signatureName: '',
      signatureRole: '',
    },
    gallery: {
      type: 'gallery',
      enabled: true,
      title: 'Gallery',
      subtitle: '',
      variant: 'grid',
      images: [],
    },
    reviews: {
      type: 'reviews',
      enabled: true,
      title: 'What our guests say',
      subtitle: '',
      variant: 'cards',
      items: [],
    },
    offers: {
      type: 'offers',
      enabled: true,
      title: 'Offers today',
      subtitle: '',
      variant: 'cards',
    },
    feedback: {
      type: 'feedback',
      enabled: true,
      title: 'Tell us how we did',
      subtitle: 'Your feedback is anonymous and helps us get better.',
      variant: 'card',
    },
    visit: {
      type: 'visit',
      enabled: true,
      title: 'Visit us',
      subtitle: '',
      variant: 'split',
      showMap: true,
      mapQuery: '',
      email: '',
      whatsapp: '',
    },
  };
  return structuredClone(sections[type]) as SiteSectionOf<T>;
}

export function defaultOpeningHours(): OpeningDay[] {
  return WEEK_DAYS.map(() => ({ closed: false, open: '11:00', close: '23:00' }));
}

export function defaultSite(): SiteContent {
  return {
    decor: 'classic',
    navbar: { variant: 'solid', showLinks: true, ctaLabel: 'View menu' },
    sections: SITE_SECTION_TYPES.map((t) => defaultSection(t)),
    footer: { variant: 'columns', tagline: '', social: {} },
  };
}

/** Is there anything to show? Empty sections stay hidden on the live site even when switched on. */
export function sectionHasContent(
  s: SiteSection,
  ctx: { dishes: number; hasContact: boolean; offers?: number },
): boolean {
  switch (s.type) {
    case 'details':
      return !!(s.cuisine || s.priceRange || s.highlights.length || s.title || s.subtitle);
    case 'menu':
      return ctx.dishes > 0;
    case 'about':
      return s.body.length > 0;
    case 'gallery':
      return s.images.length > 0;
    case 'reviews':
      return s.items.length > 0;
    case 'offers':
      return (ctx.offers ?? 0) > 0;
    case 'feedback':
      return true;
    case 'visit':
      return !!(s.hours || ctx.hasContact || s.email || s.whatsapp);
  }
}
