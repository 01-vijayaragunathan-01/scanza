import Image from 'next/image';
import Link from 'next/link';
import {
  BadgeCheck,
  ChevronRight,
  MapPin,
  MessageSquareHeart,
  Phone,
  Star,
  UtensilsCrossed,
} from 'lucide-react';
import type { SiteContent, TenantTheme } from '@scanzaa/shared';
import { cn } from '@/lib/cn';
import { openStatus } from './sections/hours';
import { HIGHLIGHT_META } from './sections/parts';
import type { SiteInfo } from './SiteHome';

/**
 * The mobile hub (SCANZAA.md Prompt 34): cover photo, logo, name, open now, the guests' rating, address, highlights,
 * then two big doors — the menu and feedback. Calm and readable on a phone; centred on wide screens.
 */
export function SiteHub({
  theme,
  site,
  info,
  primaryAction,
}: {
  theme: TenantTheme;
  site: SiteContent;
  info: SiteInfo;
  /** "Order now · T4" at a table, else "See the menu" (client-side). */
  primaryAction?: React.ReactNode;
}) {
  const details = site.sections.find((s) => s.type === 'details');
  const d = details?.type === 'details' && details.enabled ? details : null;
  const visit = site.sections.find((s) => s.type === 'visit');
  const hours = visit?.type === 'visit' && visit.enabled ? visit.hours : undefined;
  const status = hours ? openStatus(hours) : null;
  const tagline = [d?.cuisine, d?.priceRange].filter(Boolean).join(' · ');
  const mapQuery = visit?.type === 'visit' && visit.mapQuery ? visit.mapQuery : info.address;
  const cover = theme.hero.imageUrl;
  const logo = info.logoUrl ?? theme.logoUrl;

  return (
    <section aria-labelledby="hub-name" className="mx-auto w-full max-w-xl pb-6">
      <div className="relative h-40 overflow-hidden bg-(--t-primary-soft) @md:h-52 @xl:rounded-b-3xl">
        {cover && (
          <Image
            src={cover}
            alt=""
            fill
            unoptimized
            priority
            sizes="640px"
            className="object-cover"
          />
        )}
      </div>
      <div className="relative -mt-12 flex flex-col items-center px-4 text-center">
        <span className="grid size-24 place-items-center overflow-hidden rounded-full border-4 border-(--t-bg) bg-(--t-surface) shadow-md">
          {logo ? (
            <Image
              src={logo}
              alt=""
              width={96}
              height={96}
              unoptimized
              className="size-full object-cover"
            />
          ) : (
            <span
              aria-hidden
              className="font-(family-name:--t-font-heading) text-4xl font-bold text-(--t-primary-text)"
            >
              {info.name.trim().charAt(0).toUpperCase()}
            </span>
          )}
        </span>
        <h1
          id="hub-name"
          className="mt-3 flex items-center gap-1.5 font-(family-name:--t-font-heading) text-3xl font-bold text-balance"
        >
          {info.name}
          <BadgeCheck
            className="size-6 shrink-0 text-(--t-primary-text)"
            aria-label="Listed on Scanzaa"
          />
        </h1>
        {tagline && <p className="mt-1 text-sm text-(--t-muted)">{tagline}</p>}

        {(status || info.rating) && (
          <div className="mt-4 grid w-full grid-cols-2 gap-3">
            {status && (
              <div
                className={cn(
                  't-card flex flex-col items-center justify-center gap-0.5 p-3',
                  !info.rating && 'col-span-2',
                )}
              >
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 font-semibold',
                    status.open ? 'text-green-700' : 'text-red-700',
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      'size-2 rounded-full',
                      status.open ? 'bg-green-600' : 'bg-red-600',
                    )}
                  />
                  {status.open ? 'Open now' : 'Closed now'}
                </span>
                <span className="text-xs text-(--t-muted)">
                  {status.label.replace(/^(Open|Closed) now · /, '')}
                </span>
              </div>
            )}
            {info.rating && (
              <div
                className={cn(
                  't-card flex flex-col items-center justify-center gap-0.5 p-3',
                  !status && 'col-span-2',
                )}
              >
                <span className="inline-flex items-center gap-1 font-semibold">
                  <Star className="size-4 fill-amber-400 text-amber-500" aria-hidden />
                  {info.rating.average.toFixed(1)}
                  <span className="font-normal text-(--t-muted)">({info.rating.count})</span>
                </span>
                <span className="text-xs text-(--t-muted)">Guest rating</span>
              </div>
            )}
          </div>
        )}

        {info.address && (
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery ?? info.address)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex max-w-full items-center gap-1.5 rounded-full border border-(--t-line) px-4 py-2 text-sm"
          >
            <MapPin className="size-4 shrink-0 text-(--t-primary-text)" aria-hidden />
            <span className="truncate">{info.address}</span>
          </a>
        )}
        {theme.hero.subtitle && (
          <p className="mt-4 text-sm text-(--t-muted)">{theme.hero.subtitle}</p>
        )}

        {d && d.highlights.length > 0 && (
          <ul className="mt-5 grid w-full grid-cols-4 gap-2 border-y border-(--t-line) py-4">
            {d.highlights.slice(0, 8).map((h) => {
              const m = HIGHLIGHT_META[h];
              const Icon = m.icon;
              return (
                <li key={h} className="flex flex-col items-center gap-1.5 text-center text-xs">
                  <span className="grid size-10 place-items-center rounded-full bg-(--t-primary-soft) text-(--t-primary-soft-text)">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  {m.label}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <nav aria-label="Guest corner" className="mt-6 flex flex-col gap-3 px-4">
        <p className="text-center text-xs font-semibold tracking-[0.2em] text-(--t-muted) uppercase">
          Guest corner
        </p>
        <Door
          href="/menu"
          icon={<UtensilsCrossed className="size-6" aria-hidden />}
          title="View menu"
          note={info.categoryCount ? `${info.categoryCount} categories` : 'Our dishes'}
          strong
        />
        <Door
          href="/feedback"
          icon={<MessageSquareHeart className="size-6" aria-hidden />}
          title="Leave feedback"
          note="Anonymous, straight to the manager"
        />
        {info.phone && (
          <Door
            href={`tel:${info.phone.replace(/[^\d+]/g, '')}`}
            icon={<Phone className="size-6" aria-hidden />}
            title="Call us"
            note={info.phone}
          />
        )}
        {primaryAction && <div className="mt-1 flex justify-center">{primaryAction}</div>}
      </nav>
    </section>
  );
}

function Door({
  href,
  icon,
  title,
  note,
  strong,
}: {
  href: string;
  icon: React.ReactNode;
  title: string;
  note: string;
  strong?: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        't-card flex min-h-18 items-center gap-4 p-4 transition-colors focus-visible:outline-2 focus-visible:outline-(--t-primary)',
        strong && 'ring-1 ring-(--t-primary)',
      )}
    >
      <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-(--t-primary-soft) text-(--t-primary-soft-text)">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-(family-name:--t-font-heading) text-lg font-semibold">
          {title}
        </span>
        <span className="block text-sm text-(--t-muted)">{note}</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-(--t-muted)" aria-hidden />
    </Link>
  );
}
