'use client';

import { createPortal } from 'react-dom';
import { Printer } from 'lucide-react';
import type { BillSummaryDto, RestaurantDetailDto } from '@scanzaa/shared';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { formatDateTime, formatPrice, plural } from '@/lib/format';

type Restaurant = Pick<RestaurantDetailDto, 'name' | 'address' | 'phone' | 'taxPercent'>;

/** The bill itself: shown in the modal and, when printing, alone on the page. */
function BillSheet({ bill, restaurant }: { bill: BillSummaryDto; restaurant?: Restaurant }) {
  const lines = bill.orders.flatMap((o) =>
    o.items.map((i) => ({ ...i, orderNumber: o.orderNumber })),
  );
  return (
    <div className="text-sm text-ink">
      {restaurant && (
        <div className="mb-4 text-center">
          <p className="font-heading text-lg font-bold">{restaurant.name}</p>
          {restaurant.address && <p className="text-muted">{restaurant.address}</p>}
          {restaurant.phone && <p className="text-muted">{restaurant.phone}</p>}
        </div>
      )}
      <dl className="mb-3 grid grid-cols-2 gap-x-4 gap-y-1 border-y border-dashed border-line py-2">
        <dt className="text-muted">Table</dt>
        <dd className="text-right font-medium">{bill.table.label}</dd>
        <dt className="text-muted">Seated</dt>
        <dd className="text-right">{formatDateTime(bill.openedAt)}</dd>
        <dt className="text-muted">Closed</dt>
        <dd className="text-right">{formatDateTime(bill.closedAt)}</dd>
        <dt className="text-muted">Orders</dt>
        <dd className="text-right">
          {bill.orders.map((o) => `#${o.orderNumber}`).join(', ') || '—'}
        </dd>
      </dl>
      {lines.length === 0 ? (
        <p className="py-4 text-center text-muted">Nothing was ordered at this table.</p>
      ) : (
        <table className="w-full">
          <caption className="sr-only">Items</caption>
          <thead>
            <tr className="text-left text-xs text-muted">
              <th scope="col" className="pb-1 font-medium">
                Item
              </th>
              <th scope="col" className="pb-1 text-right font-medium">
                Qty
              </th>
              <th scope="col" className="pb-1 text-right font-medium">
                Amount
              </th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.id} className="align-top">
                <td className="py-0.5 pr-2">
                  {l.name}
                  <span className="text-muted"> @ {formatPrice(l.pricePaise)}</span>
                </td>
                <td className="py-0.5 text-right tabular-nums">{l.quantity}</td>
                <td className="py-0.5 text-right tabular-nums">{formatPrice(l.lineTotalPaise)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <dl className="mt-3 grid grid-cols-2 gap-y-1 border-t border-dashed border-line pt-2 tabular-nums">
        <dt>Subtotal</dt>
        <dd className="text-right">{formatPrice(bill.totals.subtotalPaise)}</dd>
        <dt>Tax{restaurant ? ` (GST ${restaurant.taxPercent}%)` : ''}</dt>
        <dd className="text-right">{formatPrice(bill.totals.taxPaise)}</dd>
        <dt className="text-base font-bold">Total</dt>
        <dd className="text-right text-base font-bold">{formatPrice(bill.totals.totalPaise)}</dd>
      </dl>
      {bill.cancelledCount > 0 && (
        <p className="mt-2 text-xs text-muted">
          {plural(bill.cancelledCount, 'cancelled order')} not included.
        </p>
      )}
      <p className="mt-4 text-center text-xs text-muted">Thank you!</p>
    </div>
  );
}

/**
 * Bill summary after closing a table's session (SCANZAA.md Prompt 17). "Print" prints only the bill: a copy is
 * portalled to <body> and globals.css hides everything else in print.
 */
export function BillModal({
  bill,
  restaurant,
  onClose,
}: {
  bill: BillSummaryDto | null;
  restaurant?: Restaurant;
  onClose: () => void;
}) {
  return (
    <>
      <Modal
        open={bill !== null}
        onClose={onClose}
        title={bill ? `Bill · ${bill.table.label}` : 'Bill'}
        description="The table is free again. Served orders are now completed."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={onClose}>
              Done
            </Button>
            <Button leftIcon={<Printer />} onClick={() => window.print()} data-autofocus>
              Print bill
            </Button>
          </>
        }
      >
        {bill && <BillSheet bill={bill} restaurant={restaurant} />}
      </Modal>
      {bill &&
        createPortal(
          <div className="print-bill hidden p-6 print:block">
            <BillSheet bill={bill} restaurant={restaurant} />
          </div>,
          document.body,
        )}
    </>
  );
}
