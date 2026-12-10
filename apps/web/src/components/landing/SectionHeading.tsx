import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** Section title + lead paragraph. Children of a <Reveal> fade in with it. */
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
    <div className={cn('max-w-2xl', align === 'center' && 'mx-auto text-center', className)}>
      <h2
        id={id}
        data-reveal
        className="text-3xl font-extrabold leading-tight text-ink sm:text-4xl"
      >
        {title}
      </h2>
      {lead && (
        <p data-reveal className="mt-4 text-lg leading-relaxed text-muted">
          {lead}
        </p>
      )}
    </div>
  );
}
