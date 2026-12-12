import type { ReactNode, SVGProps } from 'react';
import {
  Accessibility,
  Baby,
  Car,
  CreditCard,
  Leaf,
  Music,
  ShoppingBag,
  Snowflake,
  Sun,
  Truck,
  Users,
  Wifi,
  type LucideIcon,
} from 'lucide-react';
import type { SiteDecor, SiteHighlight } from '@scanzaa/shared';
import { cn } from '@/lib/cn';

/** Section rhythm: alternate the page background and the surface colour. */
export type SectionTone = 'bg' | 'surface';

/** Wrapper every website section uses: anchor id, background tone, spacing, scroll reveal. */
export function SectionShell({
  id,
  tone,
  labelledBy,
  className,
  children,
}: {
  id: string;
  tone: SectionTone;
  labelledBy?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={labelledBy}
      className={cn(
        'scroll-mt-20',
        tone === 'surface' ? 'bg-(--t-surface)' : 'bg-(--t-bg)',
        className,
      )}
    >
      <div className="t-reveal mx-auto max-w-6xl px-5 py-14 @3xl:px-8 @3xl:py-20">{children}</div>
    </section>
  );
}

/** Centred for most looks; airy and bold read better left-aligned. */
export const headingAlign = (decor: SiteDecor) =>
  decor === 'airy' || decor === 'bold' ? 'left' : 'center';

/** Section title + subtitle in the template's style (decor). */
export function SectionHeading({
  id,
  title,
  subtitle,
  decor,
  eyebrow,
}: {
  id: string;
  title: string;
  subtitle?: string;
  decor: SiteDecor;
  eyebrow?: string;
}) {
  const center = headingAlign(decor) === 'center';
  return (
    <header
      className={cn('mb-10 @3xl:mb-12', center ? 'mx-auto max-w-2xl text-center' : 'max-w-3xl')}
    >
      {eyebrow && (
        <p
          className={cn(
            'mb-3 text-xs font-semibold tracking-[0.25em] text-(--t-primary-text) uppercase',
            decor === 'elegant' && 'flex items-center justify-center gap-3',
          )}
        >
          {decor === 'elegant' && <span aria-hidden className="h-px w-8 bg-(--t-primary)" />}
          {eyebrow}
          {decor === 'elegant' && <span aria-hidden className="h-px w-8 bg-(--t-primary)" />}
        </p>
      )}
      <h2
        id={id}
        className={cn(
          'font-(family-name:--t-font-heading) text-balance',
          decor === 'elegant' && 'text-4xl font-medium tracking-wide @3xl:text-5xl',
          decor === 'bold' && 'text-4xl font-bold tracking-tight uppercase @3xl:text-6xl',
          decor === 'airy' && 'text-3xl font-semibold @3xl:text-4xl',
          decor === 'warm' && 'text-3xl font-bold @3xl:text-5xl',
          decor === 'classic' && 'text-3xl font-bold @3xl:text-4xl',
        )}
      >
        {title}
      </h2>
      <Ornament decor={decor} center={center} />
      {subtitle && (
        <p
          className={cn(
            'mt-4 text-base text-pretty text-(--t-muted) @3xl:text-lg',
            decor === 'elegant' && 'italic',
          )}
        >
          {subtitle}
        </p>
      )}
    </header>
  );
}

function Ornament({ decor, center }: { decor: SiteDecor; center: boolean }) {
  if (decor === 'warm') {
    return (
      <svg
        aria-hidden
        viewBox="0 0 120 12"
        className={cn('mt-4 h-3 w-28 text-(--t-accent)', center && 'mx-auto')}
        fill="currentColor"
      >
        <rect x="0" y="5.5" width="44" height="1" />
        <path d="M60 0l6 6-6 6-6-6z" />
        <path d="M48 3.5l2.5 2.5L48 8.5 45.5 6z" />
        <path d="M72 3.5l2.5 2.5L72 8.5 69.5 6z" />
        <rect x="76" y="5.5" width="44" height="1" />
      </svg>
    );
  }
  if (decor === 'bold') {
    return <span aria-hidden className="mt-4 block h-2 w-20 bg-(--t-accent)" />;
  }
  if (decor === 'classic') {
    return (
      <span
        aria-hidden
        className={cn('mt-4 block h-1 w-12 rounded-full bg-(--t-primary)', center && 'mx-auto')}
      />
    );
  }
  return null;
}

export const HIGHLIGHT_META: Record<SiteHighlight, { label: string; icon: LucideIcon }> = {
  'pure-veg': { label: 'Pure veg', icon: Leaf },
  'family-friendly': { label: 'Family friendly', icon: Baby },
  'air-conditioned': { label: 'Air conditioned', icon: Snowflake },
  'outdoor-seating': { label: 'Outdoor seating', icon: Sun },
  'free-wifi': { label: 'Free Wi-Fi', icon: Wifi },
  parking: { label: 'Parking', icon: Car },
  takeaway: { label: 'Takeaway', icon: ShoppingBag },
  'home-delivery': { label: 'Home delivery', icon: Truck },
  'live-music': { label: 'Live music', icon: Music },
  'private-dining': { label: 'Private dining', icon: Users },
  'wheelchair-access': { label: 'Wheelchair access', icon: Accessibility },
  'card-upi': { label: 'Cards & UPI', icon: CreditCard },
};

// ---------- brand icons (lucide no longer ships them) ----------

type IconProps = SVGProps<SVGSVGElement>;
const svg = (props: IconProps, path: ReactNode) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden {...props}>
    {path}
  </svg>
);
export const InstagramIcon = (p: IconProps) =>
  svg(
    p,
    <path d="M12 2.2c3.2 0 3.6 0 4.8.1 1.2.1 1.8.2 2.2.4.6.2 1 .5 1.4.9.4.4.7.8.9 1.4.2.4.4 1.1.4 2.2.1 1.3.1 1.6.1 4.8s0 3.6-.1 4.8c-.1 1.2-.2 1.8-.4 2.2-.2.6-.5 1-.9 1.4-.4.4-.8.7-1.4.9-.4.2-1.1.4-2.2.4-1.3.1-1.6.1-4.8.1s-3.6 0-4.8-.1c-1.2-.1-1.8-.2-2.2-.4-.6-.2-1-.5-1.4-.9-.4-.4-.7-.8-.9-1.4-.2-.4-.4-1.1-.4-2.2C2.2 15.6 2.2 15.2 2.2 12s0-3.6.1-4.8c.1-1.2.2-1.8.4-2.2.2-.6.5-1 .9-1.4.4-.4.8-.7 1.4-.9.4-.2 1.1-.4 2.2-.4C8.4 2.2 8.8 2.2 12 2.2zm0 2c-3.1 0-3.5 0-4.7.1-1.1.1-1.7.2-2.1.4-.5.2-.9.4-1.2.8-.4.4-.6.7-.8 1.2-.2.4-.3 1-.4 2.1-.1 1.2-.1 1.6-.1 4.7s0 3.5.1 4.7c.1 1.1.2 1.7.4 2.1.2.5.4.9.8 1.2.4.4.7.6 1.2.8.4.2 1 .3 2.1.4 1.2.1 1.6.1 4.7.1s3.5 0 4.7-.1c1.1-.1 1.7-.2 2.1-.4.5-.2.9-.4 1.2-.8.4-.4.6-.7.8-1.2.2-.4.3-1 .4-2.1.1-1.2.1-1.6.1-4.7s0-3.5-.1-4.7c-.1-1.1-.2-1.7-.4-2.1-.2-.5-.4-.9-.8-1.2-.4-.4-.7-.6-1.2-.8-.4-.2-1-.3-2.1-.4-1.2-.1-1.6-.1-4.7-.1zm0 3.3a4.5 4.5 0 110 9 4.5 4.5 0 010-9zm0 7.4a2.9 2.9 0 100-5.8 2.9 2.9 0 000 5.8zm5.7-7.6a1.1 1.1 0 11-2.1 0 1.1 1.1 0 012.1 0z" />,
  );
export const FacebookIcon = (p: IconProps) =>
  svg(
    p,
    <path d="M13.5 21.9v-7.5h2.5l.4-2.9h-2.9V9.6c0-.8.2-1.4 1.4-1.4h1.6V5.6c-.3 0-1.2-.1-2.3-.1-2.3 0-3.8 1.4-3.8 3.9v2.1H7.8v2.9h2.6v7.5h3.1z" />,
  );
export const YoutubeIcon = (p: IconProps) =>
  svg(
    p,
    <path d="M23 7.2s-.2-1.6-.9-2.3c-.9-.9-1.9-.9-2.3-1C16.5 3.6 12 3.6 12 3.6s-4.5 0-7.8.3c-.5.1-1.5.1-2.3 1C1.2 5.6 1 7.2 1 7.2S.8 9.1.8 11v1.8c0 1.9.2 3.8.2 3.8s.2 1.6.9 2.3c.9.9 2 .9 2.5 1 1.8.2 7.6.3 7.6.3s4.5 0 7.8-.3c.5-.1 1.5-.1 2.3-1 .7-.7.9-2.3.9-2.3s.2-1.9.2-3.8V11c0-1.9-.2-3.8-.2-3.8zM9.7 15V8.4l6.1 3.3L9.7 15z" />,
  );
export const XIcon = (p: IconProps) =>
  svg(
    p,
    <path d="M17.8 2.5h3.3l-7.2 8.2 8.5 10.8h-6.6l-5.2-6.7-6 6.7H1.3l7.7-8.8L.8 2.5h6.8l4.7 6.1 5.5-6.1zm-1.2 17.1h1.8L6.6 4.3H4.7l11.9 15.3z" />,
  );
export const GoogleIcon = (p: IconProps) =>
  svg(
    p,
    <path d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 01-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3zM12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0012 22zm-5.6-8a6 6 0 010-3.9V7.5H3.1a10 10 0 000 9zM12 6c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 003.1 7.5l3.3 2.6C7.2 7.8 9.4 6 12 6z" />,
  );
