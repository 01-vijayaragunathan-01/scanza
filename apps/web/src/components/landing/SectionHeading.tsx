import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * Title + lead. The title's words rise in one by one when it scrolls into view ([data-split],
 * LandingMotion); the lead fades up ([data-reveal]).
 */
export function SectionHeading({
  id,
  title,
  lead,
  align = 'left',
  className,
}: {
  id?: string;
  title: ReactNode;
  lead?: ReactNode;
  align?: 'left' | 'center';
  className?: string;
}) {
  return (
    <div className={cn('max-w-3xl', align === 'center' && 'mx-auto text-center', className)}>
      <h2
        id={id}
        data-split
        className="text-[clamp(2.1rem,4.8vw,3.6rem)] font-extrabold leading-[1.05] tracking-[-0.03em] text-ink"
      >
        {title}
      </h2>
      {lead && (
        <p data-reveal className="mt-5 text-lg leading-relaxed text-muted">
          {lead}
        </p>
      )}
    </div>
  );
}
