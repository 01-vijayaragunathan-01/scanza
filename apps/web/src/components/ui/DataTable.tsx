'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Button } from './Button';
import { Skeleton } from './Skeleton';

export type SortDir = 'asc' | 'desc';
export type SortState = { id: string; dir: SortDir };
type Sortable = string | number | boolean | Date | null | undefined;

export type DataTableColumn<T> = {
  id: string;
  header: ReactNode;
  /** Cell content. Defaults to String(row[id]). */
  cell?: (row: T) => ReactNode;
  /** Value to sort by (client mode). Presence makes the column sortable. */
  sortValue?: (row: T) => Sortable;
  /** Server mode: mark sortable without a sortValue. */
  sortable?: boolean;
  align?: 'left' | 'right' | 'center';
  className?: string;
  /** Hide below the md breakpoint to keep phone tables narrow. */
  hideOnMobile?: boolean;
};

export type DataTableProps<T> = {
  data: T[];
  columns: DataTableColumn<T>[];
  getRowId: (row: T) => string;
  loading?: boolean;
  empty?: ReactNode;
  onRowClick?: (row: T) => void;
  caption?: string;
  /** Client mode page size (default 10). */
  pageSize?: number;
  defaultSort?: SortState;
  /** Server mode: the API pages. `data` is the current page only. */
  pagination?: {
    page: number;
    pageSize: number;
    total: number;
    onPageChange: (page: number) => void;
  };
  /** Server mode: the API sorts. */
  sort?: { value: SortState | null; onChange: (sort: SortState | null) => void };
  className?: string;
};

function compare(a: Sortable, b: Sortable): number {
  if (a == null && b == null) return 0;
  if (a == null) return 1; // empty values last in both directions
  if (b == null) return -1;
  if (a instanceof Date || b instanceof Date) return +a - +b;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
}

const alignClass = { left: 'text-left', right: 'text-right', center: 'text-center' };

/**
 * Sortable, paginated table. Client mode (default) sorts/pages `data` in memory; pass `pagination`
 * and `sort` to let the API do it. Scrolls horizontally on narrow screens.
 */
export function DataTable<T>({
  data,
  columns,
  getRowId,
  loading,
  empty,
  onRowClick,
  caption,
  pageSize = 10,
  defaultSort,
  pagination,
  sort,
  className,
}: DataTableProps<T>) {
  const [innerSort, setInnerSort] = useState<SortState | null>(defaultSort ?? null);
  const [innerPage, setInnerPage] = useState(1);
  const sortState = sort ? sort.value : innerSort;

  const sorted = useMemo(() => {
    if (sort || !sortState) return data;
    const col = columns.find((c) => c.id === sortState.id);
    if (!col?.sortValue) return data;
    const get = col.sortValue;
    const out = [...data].sort((a, b) => compare(get(a), get(b)));
    return sortState.dir === 'desc' ? out.reverse() : out;
  }, [data, columns, sort, sortState]);

  const size = pagination?.pageSize ?? pageSize;
  const total = pagination?.total ?? sorted.length;
  const pageCount = Math.max(1, Math.ceil(total / size));
  const page = Math.min(pagination?.page ?? innerPage, pageCount);
  const rows = pagination ? sorted : sorted.slice((page - 1) * size, page * size);

  const toggleSort = (id: string) => {
    // asc → desc → off
    const next: SortState | null =
      sortState?.id !== id
        ? { id, dir: 'asc' }
        : sortState.dir === 'asc'
          ? { id, dir: 'desc' }
          : null;
    if (sort) sort.onChange(next);
    else {
      setInnerSort(next);
      setInnerPage(1);
    }
  };
  const goTo = (p: number) => (pagination ? pagination.onPageChange(p) : setInnerPage(p));

  const from = total === 0 ? 0 : (page - 1) * size + 1;
  const to = Math.min(page * size, total);

  return (
    <div className={cn('overflow-hidden rounded-xl border border-line bg-card', className)}>
      {/* relative: keeps visually hidden headings (absolute) inside the scroll area on phones */}
      <div className="relative overflow-x-auto">
        <table className="w-full min-w-max border-collapse text-sm">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead className="bg-surface text-xs uppercase tracking-wide text-muted">
            <tr>
              {columns.map((c) => {
                const sortable = Boolean(c.sortValue || c.sortable);
                const active = sortState?.id === c.id;
                const ariaSort = active
                  ? sortState.dir === 'asc'
                    ? 'ascending'
                    : 'descending'
                  : 'none';
                const Icon = !active ? ArrowUpDown : sortState.dir === 'asc' ? ArrowUp : ArrowDown;
                return (
                  <th
                    key={c.id}
                    scope="col"
                    aria-sort={sortable ? ariaSort : undefined}
                    className={cn(
                      'border-b border-line px-4 py-2.5 font-semibold',
                      alignClass[c.align ?? 'left'],
                      c.hideOnMobile && 'hidden md:table-cell',
                      c.className,
                    )}
                  >
                    {sortable ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => toggleSort(c.id)}
                        className={cn(
                          '-mx-2 h-7 px-2 text-xs uppercase tracking-wide',
                          active ? 'text-brand-800 dark:text-brand-300' : 'text-muted',
                        )}
                        rightIcon={
                          <Icon className={cn('size-3.5!', !active && 'opacity-50')} aria-hidden />
                        }
                      >
                        {c.header}
                      </Button>
                    ) : (
                      c.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {loading
              ? Array.from({ length: Math.min(size, 5) }, (_, i) => (
                  <tr key={i} className="border-b border-line last:border-0">
                    {columns.map((c) => (
                      <td
                        key={c.id}
                        className={cn('px-4 py-3', c.hideOnMobile && 'hidden md:table-cell')}
                      >
                        <Skeleton className="h-4 w-3/4" />
                      </td>
                    ))}
                  </tr>
                ))
              : rows.map((row) => (
                  <tr
                    key={getRowId(row)}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={cn(
                      'border-b border-line transition-colors last:border-0 hover:bg-surface/70',
                      onRowClick && 'cursor-pointer',
                    )}
                  >
                    {columns.map((c) => (
                      <td
                        key={c.id}
                        className={cn(
                          'px-4 py-3 align-middle',
                          alignClass[c.align ?? 'left'],
                          c.hideOnMobile && 'hidden md:table-cell',
                          c.className,
                        )}
                      >
                        {c.cell
                          ? c.cell(row)
                          : String((row as Record<string, unknown>)[c.id] ?? '')}
                      </td>
                    ))}
                  </tr>
                ))}
          </tbody>
        </table>
      </div>

      {!loading && rows.length === 0 && (
        <div className="px-4 py-10 text-center text-sm text-muted">
          {empty ?? 'Nothing here yet.'}
        </div>
      )}

      {total > size && (
        <nav
          aria-label="Pagination"
          className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-sm"
        >
          <p className="text-muted" aria-live="polite">
            {from}–{to} of {total}
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => goTo(page - 1)}
              disabled={page <= 1 || loading}
              leftIcon={<ChevronLeft aria-hidden />}
            >
              Prev
            </Button>
            <span className="tabular-nums text-muted">
              {page} / {pageCount}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => goTo(page + 1)}
              disabled={page >= pageCount || loading}
              rightIcon={<ChevronRight aria-hidden />}
            >
              Next
            </Button>
          </div>
        </nav>
      )}
    </div>
  );
}
