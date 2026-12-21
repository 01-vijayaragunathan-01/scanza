'use client';

import Link from 'next/link';
import { useTable } from './store';

/**
 * Hero button: "Order now" at a table (ordering modes), otherwise "See the menu". On the hub (Prompt 34) the menu
 * already has its own big card, so only the table's "Order now" shows there (`onlyAtTable`).
 */
export function HomeCta({
  slug,
  qrOrdering,
  onlyAtTable = false,
}: {
  slug: string;
  qrOrdering: boolean;
  onlyAtTable?: boolean;
}) {
  const table = useTable(slug);
  const order = !!table && qrOrdering;
  if (onlyAtTable && !order) return null;
  return (
    <Link href="/menu" className="t-btn btn-shine h-12 px-6 text-base">
      {order ? `Order now · ${table.tableLabel}` : 'See the menu'}
    </Link>
  );
}
