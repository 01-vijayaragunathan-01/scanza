'use client';

import Link from 'next/link';
import { useTable } from './store';

/** Hero button: "Order now" at a table (ordering modes), otherwise "See the menu". */
export function HomeCta({ slug, qrOrdering }: { slug: string; qrOrdering: boolean }) {
  const table = useTable(slug);
  const order = !!table && qrOrdering;
  return (
    <Link href="/menu" className="t-btn btn-shine h-12 px-6 text-base">
      {order ? `Order now · ${table.tableLabel}` : 'See the menu'}
    </Link>
  );
}
