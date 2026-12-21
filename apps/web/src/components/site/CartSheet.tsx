'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation } from '@tanstack/react-query';
import {
  applyLineOffers,
  isOfferLive,
  lineName,
  offerLabel,
  type OfferRule,
  MAX_LINE_QUANTITY,
  orderTotals,
  type CreatePublicOrderInput,
  type PublicOrderDto,
} from '@scanzaa/shared';
import { TenantButton } from '@/components/tenant/TenantButton';
import { VegMark } from '@/components/tenant/MenuParts';
import { ApiError, apiPost } from '@/lib/api';
import { formatPrice } from '@/lib/format';
import { toast } from '@/lib/toast';
import { QuantityStepper, Sheet } from './Sheet';
import { clearTable, saveTable, useCart, useCartStore, type TableContext } from './store';

const fieldClass =
  'mt-1.5 w-full rounded-lg border border-(--t-line) bg-(--t-surface) px-3 py-2 text-base placeholder:text-(--t-muted) focus:outline-2 focus:outline-(--t-primary)';

/** Cart: edit quantities, optional name + note, place the order → tracking page. */
export function CartSheet({
  open,
  onClose,
  slug,
  table,
  currency,
  taxPercent,
  pricesIncludeTax,
  availability,
  offers,
  categoryOf,
}: {
  open: boolean;
  onClose: () => void;
  slug: string;
  table: TableContext;
  currency: string;
  taxPercent: number;
  /** Menu prices already include GST: the total is the price (billing settings, Prompt 24). */
  pricesIncludeTax: boolean;
  /** dishId → available right now (menu + live updates). Missing = no longer on the menu. */
  availability: ReadonlyMap<string, boolean>;
  /** Prompt 31: offers on the menu and each dish's category (the server applies them; this shows the same). */
  offers: OfferRule[];
  categoryOf: ReadonlyMap<string, string>;
}) {
  const router = useRouter();
  const { lines, count, subtotalPaise: listSubtotal } = useCart(table.qrToken);
  const now = new Date();
  const offered = applyLineOffers(
    lines.map((l) => ({
      dishId: l.dishId,
      categoryId: categoryOf.get(l.dishId) ?? '',
      quantity: l.quantity,
      unitPaise: l.pricePaise,
      name: l.name,
    })),
    offers,
    now,
  );
  const subtotalPaise = listSubtotal - offered.savingsPaise;
  const usedOffers = [...new Set(offered.lines.flatMap((l) => (l.offerName ? [l.offerName] : [])))];
  const billOffers = offers.filter((o) => o.kind === 'ORDER_DISCOUNT' && isOfferLive(o, now));
  const setQuantity = useCartStore((s) => s.setQuantity);
  const clear = useCartStore((s) => s.clear);
  const [name, setName] = useState('');
  const [note, setNote] = useState('');

  const unavailable = lines.filter((l) => availability.get(l.dishId) !== true);
  const { taxPaise, totalPaise } = orderTotals(subtotalPaise, taxPercent, pricesIncludeTax);

  const place = useMutation({
    mutationFn: () => {
      const body: CreatePublicOrderInput = {
        items: lines.map((l) => ({
          dishId: l.dishId,
          quantity: l.quantity,
          ...(l.option ? { option: l.option } : {}),
          ...(l.note ? { note: l.note } : {}),
        })),
        ...(name.trim() ? { customerName: name.trim() } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
      };
      return apiPost<PublicOrderDto>(
        `/public/tables/${encodeURIComponent(table.qrToken)}/orders`,
        body,
      );
    },
    onSuccess: (order) => {
      clear(table.qrToken);
      // A new session starts after the bill is closed: keep tracking the one this order joined.
      saveTable(slug, { ...table, sessionId: order.sessionId });
      toast.success(`Order #${order.orderNumber} sent to the kitchen`);
      onClose();
      router.push('/orders');
    },
    onError: (err) => {
      if (
        err instanceof ApiError &&
        err.status === 404 &&
        err.code !== 'RESTAURANT_UNAVAILABLE' &&
        err.code !== 'RESTAURANT_NOT_PUBLISHED'
      ) {
        clearTable(slug);
        toast.error('This table’s QR code has changed. Please scan the code on your table again.');
        onClose();
        return;
      }
      toast.error(err);
    },
  });

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={`Your order · ${table.tableLabel}`}
      footer={
        lines.length > 0 ? (
          <TenantButton
            size="lg"
            className="w-full justify-between"
            disabled={place.isPending || unavailable.length > 0}
            onClick={() => place.mutate()}
          >
            <span>{place.isPending ? 'Placing order…' : 'Place order'}</span>
            <span className="tabular-nums">{formatPrice(totalPaise, currency)}</span>
          </TenantButton>
        ) : undefined
      }
    >
      {lines.length === 0 ? (
        <p className="py-6 text-center text-(--t-muted)">
          Your cart is empty. Add dishes from the menu.
        </p>
      ) : (
        <>
          <ul className="divide-y divide-(--t-line)">
            {lines.map((l) => {
              const gone = availability.get(l.dishId) !== true;
              return (
                <li key={l.key} className="flex items-start gap-3 py-3">
                  <VegMark isVeg={l.isVeg} className="mt-1" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{lineName(l.name, l.option)}</p>
                    {l.note && <p className="text-sm text-(--t-muted)">“{l.note}”</p>}
                    {gone ? (
                      <p className="text-sm font-medium text-red-700">
                        Sold out — remove it to order
                      </p>
                    ) : (
                      <p className="text-sm text-(--t-muted) tabular-nums">
                        {formatPrice(l.pricePaise, currency)} each
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <QuantityStepper
                      value={l.quantity}
                      onChange={(q) => setQuantity(table.qrToken, l.key, q)}
                      max={MAX_LINE_QUANTITY}
                      label={l.name}
                    />
                    <span className="text-sm font-semibold tabular-nums">
                      {formatPrice(l.pricePaise * l.quantity, currency)}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>

          <dl className="mt-2 space-y-1 border-t border-(--t-line) pt-3 text-sm">
            <div className="flex justify-between">
              <dt>Items ({count})</dt>
              <dd className="tabular-nums">{formatPrice(listSubtotal, currency)}</dd>
            </div>
            {offered.savingsPaise > 0 && (
              <div className="flex justify-between font-medium text-green-800">
                <dt>Offers ({usedOffers.join(', ')})</dt>
                <dd className="tabular-nums">−{formatPrice(offered.savingsPaise, currency)}</dd>
              </div>
            )}
            {taxPercent > 0 && (
              <div className="flex justify-between text-(--t-muted)">
                <dt>
                  {pricesIncludeTax ? 'Includes' : ''} GST ({taxPercent}%)
                </dt>
                <dd className="tabular-nums">{formatPrice(taxPaise, currency)}</dd>
              </div>
            )}
            <div className="flex justify-between text-base font-semibold">
              <dt>Total</dt>
              <dd className="tabular-nums">{formatPrice(totalPaise, currency)}</dd>
            </div>
          </dl>
          {billOffers.length > 0 && (
            <p className="mt-2 rounded-lg bg-(--t-primary-soft) px-3 py-2 text-xs font-medium text-(--t-primary-soft-text)">
              On the bill: {billOffers.map(offerLabel).join(' · ')}
            </p>
          )}
          <p className="mt-1 text-xs text-(--t-muted)">
            You pay at the end of your meal. Prices are confirmed when the order is placed.
          </p>

          <div className="mt-5 space-y-4">
            <div>
              <label htmlFor="order-name" className="text-sm font-medium">
                Your name <span className="font-normal text-(--t-muted)">(optional)</span>
              </label>
              <input
                id="order-name"
                autoComplete="given-name"
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={fieldClass}
              />
            </div>
            <div>
              <label htmlFor="order-note" className="text-sm font-medium">
                Note for the order <span className="font-normal text-(--t-muted)">(optional)</span>
              </label>
              <textarea
                id="order-note"
                rows={2}
                maxLength={300}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. serve the starters first"
                className={`${fieldClass} resize-none`}
              />
            </div>
          </div>
        </>
      )}
    </Sheet>
  );
}
