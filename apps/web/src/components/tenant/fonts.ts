import {
  Bricolage_Grotesque,
  Cinzel,
  Cormorant_Garamond,
  DM_Sans,
  EB_Garamond,
  Figtree,
  Fraunces,
  Inter,
  Josefin_Sans,
  Lato,
  Lexend,
  Lora,
  Manrope,
  Merriweather,
  Montserrat,
  Mulish,
  Nunito,
  Open_Sans,
  Oswald,
  Outfit,
  Playfair_Display,
  Plus_Jakarta_Sans,
  Poppins,
  Quicksand,
  Raleway,
  Roboto_Slab,
  Rubik,
  Sora,
  Space_Grotesk,
  Urbanist,
  Work_Sans,
} from 'next/font/google';
import type { SiteFont } from '@scanzaa/shared';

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

// 2026-12-24: 15 more (variable fonts; options written out in each call for next/font).
const bricolage = Bricolage_Grotesque({
  subsets: ['latin'],
  variable: '--tf-bricolage',
  display: 'swap',
  preload: false,
});
const cinzel = Cinzel({
  subsets: ['latin'],
  variable: '--tf-cinzel',
  display: 'swap',
  preload: false,
});
const ebGaramond = EB_Garamond({
  subsets: ['latin'],
  variable: '--tf-eb-garamond',
  display: 'swap',
  preload: false,
});
const figtree = Figtree({
  subsets: ['latin'],
  variable: '--tf-figtree',
  display: 'swap',
  preload: false,
});
const josefin = Josefin_Sans({
  subsets: ['latin'],
  variable: '--tf-josefin',
  display: 'swap',
  preload: false,
});
const lexend = Lexend({
  subsets: ['latin'],
  variable: '--tf-lexend',
  display: 'swap',
  preload: false,
});
const merriweather = Merriweather({
  subsets: ['latin'],
  variable: '--tf-merriweather',
  display: 'swap',
  preload: false,
});
const mulish = Mulish({
  subsets: ['latin'],
  variable: '--tf-mulish',
  display: 'swap',
  preload: false,
});
const quicksand = Quicksand({
  subsets: ['latin'],
  variable: '--tf-quicksand',
  display: 'swap',
  preload: false,
});
const robotoSlab = Roboto_Slab({
  subsets: ['latin'],
  variable: '--tf-roboto-slab',
  display: 'swap',
  preload: false,
});
const rubik = Rubik({
  subsets: ['latin'],
  variable: '--tf-rubik',
  display: 'swap',
  preload: false,
});
const sora = Sora({
  subsets: ['latin'],
  variable: '--tf-sora',
  display: 'swap',
  preload: false,
});
const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  variable: '--tf-space-grotesk',
  display: 'swap',
  preload: false,
});
const urbanist = Urbanist({
  subsets: ['latin'],
  variable: '--tf-urbanist',
  display: 'swap',
  preload: false,
});
const workSans = Work_Sans({
  subsets: ['latin'],
  variable: '--tf-work-sans',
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
  bricolage,
  cinzel,
  ebGaramond,
  figtree,
  josefin,
  lexend,
  merriweather,
  mulish,
  quicksand,
  robotoSlab,
  rubik,
  sora,
  spaceGrotesk,
  urbanist,
  workSans,
]
  .map((f) => f.variable)
  .join(' ');

type FontName = SiteFont;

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
  'Bricolage Grotesque':
    "'Scanzaa Rupee', var(--tf-bricolage), ui-sans-serif, system-ui, sans-serif",
  Cinzel: "'Scanzaa Rupee', var(--tf-cinzel), ui-serif, Georgia, serif",
  'EB Garamond': "'Scanzaa Rupee', var(--tf-eb-garamond), ui-serif, Georgia, serif",
  Figtree: "'Scanzaa Rupee', var(--tf-figtree), ui-sans-serif, system-ui, sans-serif",
  'Josefin Sans': "'Scanzaa Rupee', var(--tf-josefin), ui-sans-serif, system-ui, sans-serif",
  Lexend: "'Scanzaa Rupee', var(--tf-lexend), ui-sans-serif, system-ui, sans-serif",
  Merriweather: "'Scanzaa Rupee', var(--tf-merriweather), ui-serif, Georgia, serif",
  Mulish: "'Scanzaa Rupee', var(--tf-mulish), ui-sans-serif, system-ui, sans-serif",
  Quicksand: "'Scanzaa Rupee', var(--tf-quicksand), ui-sans-serif, system-ui, sans-serif",
  'Roboto Slab': "'Scanzaa Rupee', var(--tf-roboto-slab), ui-serif, Georgia, serif",
  Rubik: "'Scanzaa Rupee', var(--tf-rubik), ui-sans-serif, system-ui, sans-serif",
  Sora: "'Scanzaa Rupee', var(--tf-sora), ui-sans-serif, system-ui, sans-serif",
  'Space Grotesk': "'Scanzaa Rupee', var(--tf-space-grotesk), ui-sans-serif, system-ui, sans-serif",
  Urbanist: "'Scanzaa Rupee', var(--tf-urbanist), ui-sans-serif, system-ui, sans-serif",
  'Work Sans': "'Scanzaa Rupee', var(--tf-work-sans), ui-sans-serif, system-ui, sans-serif",
};
