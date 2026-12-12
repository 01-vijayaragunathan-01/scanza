'use client';

import { useState } from 'react';
import Image from 'next/image';
import { Clock, Flame } from 'lucide-react';
import { MAX_LINE_QUANTITY, type PublicMenuDishDto } from '@scanzaa/shared';
import { TenantButton } from '@/components/tenant/TenantButton';
import { VegMark } from '@/components/tenant/MenuParts';
import { formatPrice } from '@/lib/format';
import { QuantityStepper, Sheet } from './Sheet';

const SPICE = ['Not spicy', 'Mild', 'Medium', 'Hot'];
const NOTE_MAX = 200;

/** Dish details with quantity + note; "Add" puts the line in the cart. Remount (key) per dish to reset. */
export function DishSheet({
  dish,
  currency,
  canOrder,
  onClose,
  onAdd,
}: {
  dish: PublicMenuDishDto | null;
  currency: string;
  canOrder: boolean;
  onClose: () => void;
  onAdd: (dish: PublicMenuDishDto, quantity: number, note: string) => void;
}) {
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState('');
  const soldOut = dish ? !dish.isAvailable : false;

  return (
    <Sheet
      open={dish !== null}
      onClose={onClose}
      title={dish?.name ?? ''}
      hideTitle
      media={
        dish?.imageUrl ? (
          <div className="relative aspect-[16/10] w-full bg-(--t-primary-soft)">
            <Image
              src={dish.imageUrl}
              alt=""
              fill
              unoptimized
              sizes="512px"
              className="object-cover"
            />
          </div>
        ) : undefined
      }
      footer={
        dish && canOrder ? (
          <TenantButton
            size="lg"
            className="w-full justify-between"
            disabled={soldOut}
            onClick={() => onAdd(dish, quantity, note)}
          >
            <span>{soldOut ? 'Sold out' : `Add ${quantity} to order`}</span>
            {!soldOut && (
              <span className="tabular-nums">
                {formatPrice(dish.priceInPaise * quantity, currency)}
              </span>
            )}
          </TenantButton>
        ) : undefined
      }
    >
      {dish && (
        <div className="-mt-1">
          <p className="flex items-start gap-2 font-(family-name:--t-font-heading) text-xl font-bold">
            <VegMark isVeg={dish.isVeg} className="mt-1" />
            {/* The sheet's (screen-reader) title already names the dish. */}
            <span aria-hidden>{dish.name}</span>
          </p>
          <p className="mt-1 text-lg font-semibold tabular-nums">
            {formatPrice(dish.priceInPaise, currency)}
            {soldOut && (
              <span className="ml-2 text-sm font-normal text-(--t-muted)">· Sold out</span>
            )}
          </p>
          {dish.description && (
            <p className="mt-3 text-sm whitespace-pre-line text-(--t-muted)">{dish.description}</p>
          )}
          {(dish.spiceLevel > 0 || dish.prepTimeMins) && (
            <ul className="mt-3 flex flex-wrap gap-2 text-sm">
              {dish.spiceLevel > 0 && (
                <li className="inline-flex items-center gap-1 rounded-full bg-(--t-surface) px-2.5 py-1">
                  <span aria-hidden className="inline-flex text-red-600">
                    {Array.from({ length: dish.spiceLevel }, (_, i) => (
                      <Flame key={i} className="size-3.5" />
                    ))}
                  </span>
                  {SPICE[dish.spiceLevel] ?? 'Spicy'}
                </li>
              )}
              {dish.prepTimeMins ? (
                <li className="inline-flex items-center gap-1 rounded-full bg-(--t-surface) px-2.5 py-1">
                  <Clock className="size-3.5" aria-hidden />
                  About {dish.prepTimeMins} min
                </li>
              ) : null}
            </ul>
          )}

          {canOrder && !soldOut && (
            <div className="mt-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-medium">Quantity</span>
                <QuantityStepper
                  value={quantity}
                  onChange={setQuantity}
                  min={1}
                  max={MAX_LINE_QUANTITY}
                  label={dish.name}
                />
              </div>
              <div>
                <label htmlFor="dish-note" className="text-sm font-medium">
                  Note for the kitchen{' '}
                  <span className="font-normal text-(--t-muted)">(optional)</span>
                </label>
                <textarea
                  id="dish-note"
                  rows={2}
                  maxLength={NOTE_MAX}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g. less spicy, no onion"
                  className="mt-1.5 w-full resize-none rounded-lg border border-(--t-line) bg-(--t-surface) px-3 py-2 text-base placeholder:text-(--t-muted) focus:outline-2 focus:outline-(--t-primary)"
                />
              </div>
            </div>
          )}
        </div>
      )}
    </Sheet>
  );
}
