import Image from 'next/image';
import { Mail, MapPin, Phone } from 'lucide-react';
import type { ComponentType, SVGProps } from 'react';
import type { OpeningDay, SiteContent } from '@scanzaa/shared';
import { publicEnv } from '@/lib/env';
import { cn } from '@/lib/cn';
import { OpeningHours } from './sections/OpeningHours';
import { FacebookIcon, GoogleIcon, InstagramIcon, XIcon, YoutubeIcon } from './sections/parts';
import type { NavLink } from './SiteNavbar';

const SOCIAL: {
  key: keyof SiteContent['footer']['social'];
  label: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
}[] = [
  { key: 'instagram', label: 'Instagram', icon: InstagramIcon },
  { key: 'facebook', label: 'Facebook', icon: FacebookIcon },
  { key: 'youtube', label: 'YouTube', icon: YoutubeIcon },
  { key: 'x', label: 'X', icon: XIcon },
  { key: 'google', label: 'Google reviews', icon: GoogleIcon },
];

export type FooterInfo = {
  name: string;
  logoUrl?: string | null;
  address: string | null;
  phone: string | null;
  email?: string;
  hours?: OpeningDay[];
};

/** Website footer: `columns` (brand, links, hours, contact) or `simple` (one centred block). */
export function SiteFooter({
  info,
  footer,
  links,
  home,
}: {
  info: FooterInfo;
  footer: SiteContent['footer'];
  links: NavLink[];
  /** On the home page anchors stay on the page. */
  home?: boolean;
}) {
  const socials = SOCIAL.filter((s) => footer.social[s.key]);
  const year = new Date().getFullYear();
  const social = socials.length > 0 && (
    <ul className="flex gap-2">
      {socials.map(({ key, label, icon: Icon }) => (
        <li key={key}>
          <a
            href={footer.social[key]}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${info.name} on ${label}`}
            className="grid size-10 place-items-center rounded-full border border-(--t-line) transition-colors hover:bg-(--t-primary) hover:text-(--t-on-primary) motion-reduce:transition-none"
          >
            <Icon className="size-4" />
          </a>
        </li>
      ))}
    </ul>
  );
  const bottom = (
    <div className="border-t border-(--t-line)">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-5 py-5 text-xs text-(--t-muted) @3xl:flex-row @3xl:px-8">
        <p>
          © {year} {info.name}
          {/* For the restaurant's own staff (guests never sign in). */}
          <span aria-hidden> · </span>
          <a href="/staff" className="underline-offset-2 hover:underline">
            Staff sign in
          </a>
        </p>
        <p>
          Website by{' '}
          <a
            href={publicEnv.siteUrl}
            className="font-medium underline-offset-2 hover:underline"
            rel="noopener"
          >
            Scanzaa
          </a>
        </p>
      </div>
    </div>
  );
  const brand = (
    <div className={cn('flex items-center gap-3', footer.variant === 'simple' && 'justify-center')}>
      {info.logoUrl && (
        <Image
          src={info.logoUrl}
          alt=""
          width={44}
          height={44}
          unoptimized
          className="size-11 rounded-(--t-card-radius) object-cover"
        />
      )}
      <p className="font-(family-name:--t-font-heading) text-2xl font-semibold">{info.name}</p>
    </div>
  );

  if (footer.variant === 'simple') {
    return (
      <footer className="border-t border-(--t-line) bg-(--t-surface)">
        <div className="mx-auto flex max-w-3xl flex-col items-center gap-4 px-5 py-12 text-center">
          {brand}
          {footer.tagline && (
            <p className="max-w-md text-pretty text-(--t-muted)">{footer.tagline}</p>
          )}
          {(info.address || info.phone) && (
            <p className="text-sm text-(--t-muted)">
              {[info.address, info.phone].filter(Boolean).join(' · ')}
            </p>
          )}
          {social}
        </div>
        {bottom}
      </footer>
    );
  }

  const heading = 'mb-4 text-xs font-semibold tracking-[0.2em] text-(--t-muted) uppercase';
  return (
    <footer className="border-t border-(--t-line) bg-(--t-surface)">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 @2xl:grid-cols-2 @3xl:px-8 @5xl:grid-cols-4">
        <div className="space-y-4">
          {brand}
          {footer.tagline && <p className="text-pretty text-(--t-muted)">{footer.tagline}</p>}
          {social}
        </div>
        {links.length > 0 && (
          <nav aria-label="Footer">
            <h2 className={heading}>Explore</h2>
            <ul className="space-y-2">
              {links.map((l) => (
                <li key={l.label}>
                  <a
                    href={l.href ?? (home ? `#${l.anchor}` : `/#${l.anchor}`)}
                    className="underline-offset-4 hover:underline"
                  >
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        )}
        {info.hours && (
          <div>
            <h2 className={heading}>Hours</h2>
            <OpeningHours hours={info.hours} compact />
          </div>
        )}
        {(info.address || info.phone || info.email) && (
          <div>
            <h2 className={heading}>Contact</h2>
            <ul className="space-y-3 text-sm">
              {info.address && (
                <li className="flex gap-2">
                  <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span className="whitespace-pre-line">{info.address}</span>
                </li>
              )}
              {info.phone && (
                <li className="flex gap-2">
                  <Phone className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <a
                    href={`tel:${info.phone.replace(/\s+/g, '')}`}
                    className="underline-offset-4 hover:underline"
                  >
                    {info.phone}
                  </a>
                </li>
              )}
              {info.email && (
                <li className="flex gap-2">
                  <Mail className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <a
                    href={`mailto:${info.email}`}
                    className="break-all underline-offset-4 hover:underline"
                  >
                    {info.email}
                  </a>
                </li>
              )}
            </ul>
          </div>
        )}
      </div>
      {bottom}
    </footer>
  );
}

/** Plain (unthemed) page for a site that can't be shown: suspended, draft or the API is down. */
export function SiteMessage({ title, message }: { title: string; message: string }) {
  return (
    <main id="main" className="grid min-h-dvh place-items-center bg-white p-6 text-center text-ink">
      <div className="max-w-sm">
        <h1 className="text-2xl font-semibold">{title}</h1>
        <p className="mt-2 text-muted">{message}</p>
      </div>
    </main>
  );
}
