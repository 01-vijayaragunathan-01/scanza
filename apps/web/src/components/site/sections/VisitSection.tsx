import { Clock, Mail, MapPin, MessageCircle, Navigation, Phone } from 'lucide-react';
import type { ReactNode } from 'react';
import type { SiteDecor, SiteSectionOf } from '@scanzaa/shared';
import { cn } from '@/lib/cn';
import { OpeningHours } from './OpeningHours';
import { SectionHeading, SectionShell, type SectionTone } from './parts';

export const mapsSearchUrl = (q: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
export const directionsUrl = (q: string) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q)}`;

/** Hours, address with a map, and one-tap call / WhatsApp / directions. */
export function VisitSection({
  section: s,
  decor,
  tone,
  name,
  address,
  phone,
}: {
  section: SiteSectionOf<'visit'>;
  decor: SiteDecor;
  tone: SectionTone;
  name: string;
  address: string | null;
  phone: string | null;
}) {
  const place = s.mapQuery || [name, address].filter(Boolean).join(', ');
  const hasPlace = !!(s.mapQuery || address);
  const map =
    s.showMap && hasPlace ? (
      <div className="relative min-h-72 overflow-hidden rounded-(--t-card-radius) border border-(--t-line) bg-(--t-surface)">
        <iframe
          title={`Map showing ${name}`}
          src={`https://maps.google.com/maps?q=${encodeURIComponent(place)}&z=15&output=embed`}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          className="absolute inset-0 size-full border-0"
        />
      </div>
    ) : null;

  const actions = (
    <div className="flex flex-wrap gap-3">
      {phone && (
        <a href={`tel:${phone.replace(/\s+/g, '')}`} className="t-btn btn-shine h-11 px-5">
          <Phone className="size-4" aria-hidden /> Call
        </a>
      )}
      {s.whatsapp && (
        <a
          href={`https://wa.me/${s.whatsapp}`}
          target="_blank"
          rel="noopener noreferrer"
          className="t-btn btn-shine h-11 px-5"
        >
          <MessageCircle className="size-4" aria-hidden /> WhatsApp
        </a>
      )}
      {hasPlace && (
        <a
          href={directionsUrl(place)}
          target="_blank"
          rel="noopener noreferrer"
          className="t-btn btn-shine h-11 px-5"
        >
          <Navigation className="size-4" aria-hidden /> Directions
        </a>
      )}
    </div>
  );

  const info = (
    <div className="space-y-7">
      {s.hours && (
        <Block icon={<Clock />} title="Opening hours">
          <OpeningHours hours={s.hours} />
        </Block>
      )}
      {address && (
        <Block icon={<MapPin />} title="Address">
          <a
            href={mapsSearchUrl(place)}
            target="_blank"
            rel="noopener noreferrer"
            className="whitespace-pre-line underline-offset-4 hover:underline"
          >
            {address}
          </a>
        </Block>
      )}
      {(phone || s.email) && (
        <Block icon={s.email && !phone ? <Mail /> : <Phone />} title="Contact">
          <ul className="space-y-1">
            {phone && (
              <li>
                <a
                  href={`tel:${phone.replace(/\s+/g, '')}`}
                  className="underline-offset-4 hover:underline"
                >
                  {phone}
                </a>
              </li>
            )}
            {s.email && (
              <li>
                <a
                  href={`mailto:${s.email}`}
                  className="break-all underline-offset-4 hover:underline"
                >
                  {s.email}
                </a>
              </li>
            )}
          </ul>
        </Block>
      )}
      {actions}
    </div>
  );

  return (
    <SectionShell id="visit" tone={tone} labelledBy="visit-title">
      <SectionHeading
        id="visit-title"
        title={s.title || 'Visit us'}
        subtitle={s.subtitle}
        decor={decor}
      />
      {s.variant === 'split' ? (
        <div className={cn('grid gap-10', map && '@3xl:grid-cols-2')}>
          {info}
          {map}
        </div>
      ) : (
        <div className="space-y-10">
          <div className="mx-auto max-w-xl">{info}</div>
          {map}
        </div>
      )}
    </SectionShell>
  );
}

function Block({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="flex gap-4">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-(--t-primary-soft) text-(--t-primary-soft-text) [&_svg]:size-5">
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="mb-1.5 font-(family-name:--t-font-heading) text-lg font-semibold">
          {title}
        </h3>
        {children}
      </div>
    </div>
  );
}
