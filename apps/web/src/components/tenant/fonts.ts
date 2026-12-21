import {
  Cormorant_Garamond,
  DM_Sans,
  Fraunces,
  Inter,
  Lato,
  Lora,
  Manrope,
  Montserrat,
  Nunito,
  Open_Sans,
  Oswald,
  Outfit,
  Playfair_Display,
  Plus_Jakarta_Sans,
  Poppins,
  Raleway,
} from 'next/font/google';
import type { BODY_FONTS, HEADING_FONTS } from '@scanzaa/shared';

/**
 * Every font a tenant theme can pick (SCANZAA.md Part 8). `preload: false`: a page only downloads the files its
 * theme actually uses (the @font-face rules are cheap), instead of preloading all nine.
 */
const poppins = Poppins({
  subsets: ['latin'],
  weight: ['400', '600', '700'],
  variable: '--tf-poppins',
  display: 'swap',
  preload: false,
});
const playfair = Playfair_Display({
  subsets: ['latin'],
  variable: '--tf-playfair',
  display: 'swap',
  preload: false,
});
const inter = Inter({
  subsets: ['latin'],
  variable: '--tf-inter',
  display: 'swap',
  preload: false,
});
const lora = Lora({ subsets: ['latin'], variable: '--tf-lora', display: 'swap', preload: false });
const montserrat = Montserrat({
  subsets: ['latin'],
  variable: '--tf-montserrat',
  display: 'swap',
  preload: false,
});
const openSans = Open_Sans({
  subsets: ['latin'],
  variable: '--tf-open-sans',
  display: 'swap',
  preload: false,
});
const lato = Lato({
  subsets: ['latin'],
  weight: ['400', '700'],
  variable: '--tf-lato',
  display: 'swap',
  preload: false,
});

// Variable font (weights 300–700): fixed weights made Google answer with "kit" URLs that Turbopack's dev font
// loader cannot parse ("next/font/google queries have exactly one entry"), breaking every page that previews a site.
const cormorant = Cormorant_Garamond({
  subsets: ['latin'],
  style: ['normal', 'italic'],
  variable: '--tf-cormorant',
  display: 'swap',
  preload: false,
});
const oswald = Oswald({
  subsets: ['latin'],
  variable: '--tf-oswald',
  display: 'swap',
  preload: false,
});

// Prompt 34: more fonts. All variable (no `weight` list), so dev never gets the fixed-weight "kit" URLs.
// (next/font needs the options written out in each call: no shared object or spread.)
const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--tf-jakarta',
  display: 'swap',
  preload: false,
});
const outfit = Outfit({
  subsets: ['latin'],
  variable: '--tf-outfit',
  display: 'swap',
  preload: false,
});
const fraunces = Fraunces({
  subsets: ['latin'],
  variable: '--tf-fraunces',
  display: 'swap',
  preload: false,
});
const raleway = Raleway({
  subsets: ['latin'],
  variable: '--tf-raleway',
  display: 'swap',
  preload: false,
});
const dmSans = DM_Sans({
  subsets: ['latin'],
  variable: '--tf-dm-sans',
  display: 'swap',
  preload: false,
});
const nunito = Nunito({
  subsets: ['latin'],
  variable: '--tf-nunito',
  display: 'swap',
  preload: false,
});
const manrope = Manrope({
  subsets: ['latin'],
  variable: '--tf-manrope',
  display: 'swap',
  preload: false,
});

/** Put on the tenant root so the font variables below exist. */
export const tenantFontClasses = [
  poppins,
  playfair,
  inter,
  lora,
  montserrat,
  openSans,
  lato,
  cormorant,
  oswald,
  jakarta,
  outfit,
  fraunces,
  raleway,
  dmSans,
  nunito,
  manrope,
]
  .map((f) => f.variable)
  .join(' ');

type FontName = (typeof HEADING_FONTS)[number] | (typeof BODY_FONTS)[number];

export const FONT_STACK: Record<FontName, string> = {
  Poppins: "'Scanzaa Rupee', var(--tf-poppins), ui-sans-serif, system-ui, sans-serif",
  'Playfair Display': "'Scanzaa Rupee', var(--tf-playfair), ui-serif, Georgia, serif",
  Inter: "'Scanzaa Rupee', var(--tf-inter), ui-sans-serif, system-ui, sans-serif",
  Lora: "'Scanzaa Rupee', var(--tf-lora), ui-serif, Georgia, serif",
  Montserrat: "'Scanzaa Rupee', var(--tf-montserrat), ui-sans-serif, system-ui, sans-serif",
  'Open Sans': "'Scanzaa Rupee', var(--tf-open-sans), ui-sans-serif, system-ui, sans-serif",
  Lato: "'Scanzaa Rupee', var(--tf-lato), ui-sans-serif, system-ui, sans-serif",
  'Cormorant Garamond': "'Scanzaa Rupee', var(--tf-cormorant), ui-serif, Georgia, serif",
  Oswald: "'Scanzaa Rupee', var(--tf-oswald), Impact, ui-sans-serif, sans-serif",
  'Plus Jakarta Sans': "'Scanzaa Rupee', var(--tf-jakarta), ui-sans-serif, system-ui, sans-serif",
  Outfit: "'Scanzaa Rupee', var(--tf-outfit), ui-sans-serif, system-ui, sans-serif",
  Fraunces: "'Scanzaa Rupee', var(--tf-fraunces), ui-serif, Georgia, serif",
  Raleway: "'Scanzaa Rupee', var(--tf-raleway), ui-sans-serif, system-ui, sans-serif",
  'DM Sans': "'Scanzaa Rupee', var(--tf-dm-sans), ui-sans-serif, system-ui, sans-serif",
  Nunito: "'Scanzaa Rupee', var(--tf-nunito), ui-sans-serif, system-ui, sans-serif",
  Manrope: "'Scanzaa Rupee', var(--tf-manrope), ui-sans-serif, system-ui, sans-serif",
};
