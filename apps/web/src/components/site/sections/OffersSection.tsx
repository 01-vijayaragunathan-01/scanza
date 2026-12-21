import { BadgePercent } from 'lucide-react';
import { offerLabel, type OfferRule, type SiteDecor, type SiteSectionOf } from '@scanzaa/shared';
import { cn } from '@/lib/cn';
import { SectionHeading, SectionShell, type SectionTone } from './parts';

/** Days and hours of an offer in a few words ("Mon, Tue · 3 pm – 6 pm"). */
function when(o: OfferRule): string | null {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const parts: string[] = [];
  if (o.days.length > 0 && o.days.length < 7) parts.push(o.days.map((d) => days[d]).join(', '));
  if (o.startTime && o.endTime) parts.push(`${o.startTime} – ${o.endTime}`);
  if (o.endsOn) parts.push(`until ${o.endsOn}`);
  return parts.join(' · ') || null;
}

/** The restaurant's offers (from its Offers page), as cards or a slim strip (Prompt 34). */
export function OffersSection({
  section: s,
  offers,
  decor,
  tone,
}: {
  section: SiteSectionOf<'offers'>;
  offers: OfferRule[];
  decor: SiteDecor;
  tone: SectionTone;
}) {
  if (s.variant === 'strip') {
    return (
      <section
        aria-label={s.title || 'Offers'}
        className="bg-(--t-primary-soft) text-(--t-primary-soft-text)"
      >
        <ul className="mx-auto flex max-w-6xl flex-wrap justify-center gap-x-6 gap-y-2 px-4 py-3 text-sm font-semibold">
          {offers.map((o) => (
            <li key={o.id} className="inline-flex items-center gap-1.5">
              <BadgePercent className="size-4" aria-hidden />
              {o.name}: {offerLabel(o)}
            </li>
          ))}
        </ul>
      </section>
    );
  }
  return (
    <SectionShell id="offers" tone={tone} labelledBy="offers-title">
      <SectionHeading
        id="offers-title"
        title={s.title || 'Offers today'}
        subtitle={s.subtitle}
        decor={decor}
      />
      <ul className={cn('grid gap-4', offers.length > 1 && '@2xl:grid-cols-2 @4xl:grid-cols-3')}>
        {offers.map((o) => (
          <li key={o.id} className="t-card flex items-start gap-3 p-5">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-(--t-primary-soft) text-(--t-primary-soft-text)">
              <BadgePercent className="size-5" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="font-(family-name:--t-font-heading) text-lg font-semibold">{o.name}</p>
              <p className="font-medium text-(--t-primary-text)">{offerLabel(o)}</p>
              {when(o) && <p className="mt-1 text-sm text-(--t-muted)">{when(o)}</p>}
            </div>
          </li>
        ))}
      </ul>
    </SectionShell>
  );
}
