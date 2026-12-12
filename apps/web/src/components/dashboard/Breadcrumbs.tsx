'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/cn';
import { itemForSegments, type NavItem } from './nav';

type Crumb = { label: string; href: string };

/** cuid / uuid-looking path segments are record ids: shown as "Details", not the raw id. */
const looksLikeId = (s: string) => /^[a-z0-9-]{20,}$/i.test(s) && /\d/.test(s);
const titleCase = (s: string) =>
  decodeURIComponent(s)
    .replace(/[-_]+/g, ' ')
    .replace(/^\w/, (c) => c.toUpperCase());

/**
 * Breadcrumbs from the URL and the nav config: base (Dashboard / restaurant name) › section › sub-pages.
 * On phones only the current page's parent and the page show.
 */
export function Breadcrumbs({
  basePath,
  baseLabel,
  items,
}: {
  basePath: string;
  baseLabel: string;
  items: readonly NavItem[];
}) {
  const pathname = usePathname();
  const rest = pathname.startsWith(basePath)
    ? pathname.slice(basePath.length).split('/').filter(Boolean)
    : [];

  const crumbs: Crumb[] = [{ label: baseLabel, href: basePath }];
  const item = itemForSegments(items, rest);
  let used = 0;
  if (item && item.segment !== '') {
    used = item.segment.split('/').length;
    crumbs.push({ label: item.label, href: `${basePath}/${item.segment}` });
  }
  rest.slice(used).forEach((seg, i) => {
    crumbs.push({
      label: looksLikeId(seg) ? 'Details' : titleCase(seg),
      href: `${basePath}/${rest.slice(0, used + i + 1).join('/')}`,
    });
  });

  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1.5 text-sm">
        {crumbs.map((c, i) => {
          const last = i === crumbs.length - 1;
          return (
            <li
              key={c.href}
              className={cn(
                'flex min-w-0 items-center gap-1.5',
                // Phones: keep the last two.
                i < crumbs.length - 2 && 'hidden sm:flex',
              )}
            >
              {i > 0 && (
                <ChevronRight
                  className={cn(
                    'size-4 shrink-0 text-muted/80',
                    i === crumbs.length - 2 && 'max-sm:hidden',
                  )}
                  aria-hidden
                />
              )}
              {last ? (
                <span aria-current="page" className="truncate font-semibold text-ink">
                  {c.label}
                </span>
              ) : (
                <Link
                  href={c.href}
                  className="truncate rounded text-muted hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-brand-600 dark:hover:text-brand-300"
                >
                  {c.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
