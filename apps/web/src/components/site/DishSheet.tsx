'use client';

import { useState } from 'react';
import Image from 'next/image';
import { Clock, Flame } from 'lucide-react';
import {
  dishChoices,
  dishOffer,
  dishTag,
  type OfferRule,
  MAX_LINE_QUANTITY,
  type DishOptionDto,
  type PublicMenuDishDto,
} from '@scanzaa/shared';
import { cn } from '@/lib/cn';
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
  offers = [],
  categoryId = '',
}: {
  dish: PublicMenuDishDto | null;
  currency: string;
  canOrder: boolean;
  offers?: OfferRule[];
  categoryId?: string;
  onClose: () => void;
  onAdd: (
    dish: PublicMenuDishDto,
    quantity: number,
    note: string,
    option: DishOptionDto | undefined,
  ) => void;
}) {
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState('');
  const choices = dish ? dishChoices(dish) : [];
  // Nothing preselected: the guest picks the portion (a wrong default is an easy mistake to miss).
  const [optionName, setOptionName] = useState<string | null>(null);
  const option = choices.find((c) => c.name === optionName);
  const [view, setView] = useState<'front' | 'top'>('front');
  const photo = view === 'top' && dish?.topImageUrl ? dish.topImageUrl : dish?.imageUrl;
  const tag = dish && dish.dishType !== 'BOTH' ? dishTag(dish) : null;
  const soldOut = dish ? !dish.isAvailable : false;
  const listUnit = option?.priceInPaise ?? dish?.priceInPaise ?? 0;
  const deal = dish
    ? dishOffer({ id: dish.id, categoryId, pricePaise: listUnit }, offers, new Date())
    : { pricePaise: listUnit, labels: [] };
  const unitPrice = deal.pricePaise;
  const needsChoice = choices.length > 0 && !option;

  return (
    <Sheet
      open={dish !== null}
      onClose={onClose}
      title={dish?.name ?? ''}
      hideTitle
      media={
        photo ? (
          <div className="relative aspect-[16/10] w-full bg-(--t-primary-soft)">
            <Image src={photo} alt="" fill unoptimized sizes="512px" className="object-cover" />
            {dish?.topImageUrl && dish.imageUrl && (
              <div
                role="group"
                aria-label="Photo"
                className="absolute bottom-2 left-2 flex rounded-full bg-black/55 p-0.5 text-xs font-medium text-white"
              >
                {(['front', 'top'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={view === v}
                    onClick={() => setView(v)}
                    className={cn('rounded-full px-3 py-1', view === v && 'bg-white text-black')}
                  >
                    {v === 'front' ? 'Front view' : 'Top view'}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : undefined
      }
      footer={
        dish && canOrder ? (
          <TenantButton
            size="lg"
            className="w-full justify-between"
            disabled={soldOut || needsChoice}
            onClick={() => onAdd(dish, quantity, note, option)}
          >
            <span>
              {soldOut ? 'Sold out' : needsChoice ? 'Choose an option' : `Add ${quantity} to order`}
            </span>
            {!soldOut && !needsChoice && (
              <span className="tabular-nums">{formatPrice(unitPrice * quantity, currency)}</span>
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
          {[tag, ...deal.labels].filter(Boolean).map((t) => (
            <span
              key={t}
              className="mt-1.5 mr-1.5 inline-block rounded-full bg-(--t-primary-soft) px-2.5 py-0.5 text-xs font-semibold text-(--t-primary-soft-text)"
            >
              {t}
            </span>
          ))}
          {dish.comboItems?.length ? (
            <ul className="mt-2 text-sm">
              {dish.comboItems.map((c) => (
                <li key={c.name}>
                  {c.quantity}× {c.name}
                </li>
              ))}
            </ul>
          ) : null}
          <p className="mt-1 text-lg font-semibold tabular-nums">
            {choices.length > 0 && !option && (
              <span className="mr-1 text-sm font-normal text-(--t-muted)">from</span>
            )}
            {(option || !choices.length) && unitPrice < listUnit && (
              <s className="mr-2 text-base font-normal text-(--t-muted)">
                {formatPrice(listUnit, currency)}
              </s>
            )}
            {formatPrice(
              option || !choices.length
                ? unitPrice
                : Math.min(...choices.map((c) => c.priceInPaise)),
              currency,
            )}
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

          {choices.length > 0 && !soldOut && (
            <fieldset className="mt-5">
              <legend className="text-sm font-medium">
                {dish.pricing === 'DRY_GRAVY' ? 'Dry or gravy?' : 'Choose one'}
              </legend>
              <div role="radiogroup" className="mt-2 grid grid-cols-2 gap-2">
                {choices.map((c) => {
                  const on = c.name === optionName;
                  return (
                    <button
                      key={c.name}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setOptionName(c.name)}
                      className={cn(
                        'flex min-h-12 items-center justify-between gap-2 rounded-(--t-radius) border px-3 py-2 text-left text-sm transition-colors',
                        on
                          ? 'border-(--t-primary) bg-(--t-primary-soft) font-semibold text-(--t-primary-soft-text)'
                          : 'border-(--t-line) bg-(--t-surface)',
                      )}
                    >
                      <span>{c.name}</span>
                      <span className="tabular-nums">{formatPrice(c.priceInPaise, currency)}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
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
