import Image from 'next/image';
import type { SiteDecor, SiteSectionOf } from '@scanzaa/shared';
import { cn } from '@/lib/cn';
import { SectionHeading, SectionShell, type SectionTone } from './parts';

/** The restaurant's story: photo beside the text (either side) or centred text over a wide photo. */
export function AboutSection({
  section: s,
  decor,
  tone,
}: {
  section: SiteSectionOf<'about'>;
  decor: SiteDecor;
  tone: SectionTone;
}) {
  const paragraphs = s.body
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  const text = (
    <div className={cn(s.variant === 'centered' && 'mx-auto max-w-2xl text-center')}>
      <div className="space-y-4 text-base leading-relaxed text-pretty @3xl:text-lg">
        {paragraphs.map((p, i) => (
          <p key={i} className="whitespace-pre-line">
            {p}
          </p>
        ))}
      </div>
      {s.signatureName && (
        <p className="mt-8">
          <span className="block font-(family-name:--t-font-heading) text-2xl italic">
            {s.signatureName}
          </span>
          {s.signatureRole && (
            <span className="mt-1 block text-sm tracking-wide text-(--t-muted) uppercase">
              {s.signatureRole}
            </span>
          )}
        </p>
      )}
    </div>
  );

  if (s.variant === 'centered' || !s.imageUrl) {
    return (
      <SectionShell id="about" tone={tone} labelledBy="about-title">
        <SectionHeading
          id="about-title"
          title={s.title || 'Our story'}
          subtitle={s.subtitle}
          decor={decor}
        />
        {text}
        {s.imageUrl && (
          <div className="relative mx-auto mt-12 aspect-[21/9] max-w-5xl overflow-hidden rounded-(--t-card-radius)">
            <Image
              src={s.imageUrl}
              alt=""
              fill
              unoptimized
              sizes="(min-width: 1024px) 1024px, 100vw"
              className="object-cover"
            />
          </div>
        )}
      </SectionShell>
    );
  }

  return (
    <SectionShell id="about" tone={tone} labelledBy="about-title">
      <div className="grid items-center gap-10 @3xl:grid-cols-2 @3xl:gap-16">
        <div
          className={cn(
            'relative aspect-[4/5] overflow-hidden rounded-(--t-card-radius) @3xl:aspect-[4/5]',
            s.variant === 'image-right' && '@3xl:order-2',
          )}
        >
          <Image
            src={s.imageUrl}
            alt=""
            fill
            unoptimized
            sizes="(min-width: 768px) 50vw, 100vw"
            className="object-cover"
          />
          {decor === 'elegant' && (
            <span
              aria-hidden
              className="pointer-events-none absolute inset-3 border border-white/40"
            />
          )}
        </div>
        <div>
          <SectionHeading
            id="about-title"
            title={s.title || 'Our story'}
            subtitle={s.subtitle}
            decor={decor === 'elegant' || decor === 'warm' || decor === 'classic' ? 'airy' : decor}
          />
          {text}
        </div>
      </div>
    </SectionShell>
  );
}
