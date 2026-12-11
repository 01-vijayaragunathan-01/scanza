'use client';

import Link from 'next/link';
import type { OrderingMode } from '@renza/shared';
import { ScanNotice } from './ScanNotice';
import { useTable } from './store';

/** Hero button: "Order now" at a table (ordering modes), otherwise "See the menu". */
export function HomeCta({ slug, orderingMode }: { slug: string; orderingMode: OrderingMode }) {
  const table = useTable(slug);
  const order = !!table && orderingMode !== 'WAITER_ONLY';
  return (
    <Link href="/menu" className="t-btn btn-shine h-12 px-6 text-base">
      {order ? `Order now · ${table.tableLabel}` : 'See the menu'}
    </Link>
  );
}

/** "Scan the QR on your table to order", only when the site wasn't opened from a table QR. */
export function BrowseNotice({
  slug,
  orderingMode,
  className,
}: {
  slug: string;
  orderingMode: OrderingMode;
  className?: string;
}) {
  const table = useTable(slug);
  if (table !== null) return null; // undefined: not read yet (no flash); object: at a table
  return <ScanNotice orderingMode={orderingMode} className={className} />;
}
