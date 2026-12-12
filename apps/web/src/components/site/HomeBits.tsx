'use client';

import Link from 'next/link';
import type { OrderingMode } from '@scanzaa/shared';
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
