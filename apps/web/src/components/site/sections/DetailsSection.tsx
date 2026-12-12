import type { SiteDecor, SiteSectionOf } from '@scanzaa/shared';
import { cn } from '@/lib/cn';
import { HIGHLIGHT_META, SectionHeading, SectionShell, type SectionTone } from './parts';

/** Cuisine, price range and highlights ("Pure veg", "Parking"…): a slim band or a grid of tiles. */
export function DetailsSection({
  section: s,
  decor,
  tone,
}: {
  section: SiteSectionOf<'details'>;
  decor: SiteDecor;
  tone: SectionTone;
}) {
  const facts = [s.cuisine, s.priceRange].filter(Boolean);
  const heading = s.title ? (
    <SectionHeading id="details-title" title={s.title} subtitle={s.subtitle} decor={decor} />
  ) : null;

  if (s.variant === 'cards') {
    return (
      <SectionShell id="details" tone={tone} labelledBy={s.title ? 'details-title' : undefined}>
        {heading}
        {facts.length > 0 && (
          <p className="mb-8 text-center font-(family-name:--t-font-heading) text-2xl font-semibold @3xl:text-3xl">
            {facts.join(' · ')}
          </p>
        )}
        {s.highlights.length > 0 && (
          <ul className="grid grid-cols-2 gap-3 @2xl:grid-cols-3 @4xl:grid-cols-4">
            {s.highlights.map((h) => {
              const { label, icon: Icon } = HIGHLIGHT_META[h];
              return (
                <li
                  key={h}
                  className="flex items-center gap-3 rounded-(--t-card-radius) border border-(--t-line) bg-(--t-bg) p-4"
                >
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-(--t-primary-soft) text-(--t-primary-soft-text)">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <span className="font-medium">{label}</span>
                </li>
              );
            })}
          </ul>
        )}
      </SectionShell>
    );
  }

  // strip: one quiet band under the hero
  return (
    <section
      id="details"
      aria-label={s.title || 'About the restaurant'}
      className={cn(
        'border-y border-(--t-line)',
        tone === 'surface' ? 'bg-(--t-surface)' : 'bg-(--t-bg)',
      )}
    >
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-4 px-5 py-6 text-center @3xl:flex-row @3xl:justify-between @3xl:px-8 @3xl:text-left">
        {(s.title || facts.length > 0) && (
          <div>
            {s.title && (
              <h2 className="font-(family-name:--t-font-heading) text-xl font-semibold">
                {s.title}
              </h2>
            )}
            {facts.length > 0 && (
              <p
                className={cn(
                  'font-(family-name:--t-font-heading)',
                  s.title ? 'text-(--t-muted)' : 'text-xl font-semibold',
                )}
              >
                {facts.join(' · ')}
              </p>
            )}
            {s.subtitle && <p className="text-sm text-(--t-muted)">{s.subtitle}</p>}
          </div>
        )}
        {s.highlights.length > 0 && (
          <ul className="flex flex-wrap justify-center gap-x-5 gap-y-2 @3xl:justify-end">
            {s.highlights.map((h) => {
              const { label, icon: Icon } = HIGHLIGHT_META[h];
              return (
                <li key={h} className="inline-flex items-center gap-2 text-sm font-medium">
                  <Icon className="size-4 text-(--t-primary-text)" aria-hidden />
                  {label}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
