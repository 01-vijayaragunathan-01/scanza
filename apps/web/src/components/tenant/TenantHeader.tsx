import Image from 'next/image';
import type { ReactNode } from 'react';

/** Top bar: logo (or initial) and restaurant name. */
export function TenantHeader({
  name,
  logoUrl,
  actions,
}: {
  name: string;
  logoUrl?: string | null;
  actions?: ReactNode;
}) {
  return (
    <header className="sticky top-0 z-10 border-b border-(--t-line) bg-(--t-bg)/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 @3xl:h-16 @3xl:px-8">
        {logoUrl ? (
          <Image
            src={logoUrl}
            alt=""
            width={40}
            height={40}
            unoptimized
            className="size-9 rounded-(--t-card-radius) object-cover @3xl:size-10"
          />
        ) : (
          <span
            aria-hidden
            className="grid size-9 place-items-center rounded-(--t-card-radius) bg-(--t-primary) font-(family-name:--t-font-heading) font-bold text-(--t-on-primary) @3xl:size-10"
          >
            {name.trim().charAt(0).toUpperCase() || 'R'}
          </span>
        )}
        <span className="min-w-0 flex-1 truncate font-(family-name:--t-font-heading) text-lg font-semibold">
          {name || 'Your restaurant'}
        </span>
        {actions}
      </div>
    </header>
  );
}
