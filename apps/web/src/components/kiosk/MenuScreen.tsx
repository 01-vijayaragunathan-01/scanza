'use client';

import { useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import Image from 'next/image';
import { ArrowLeft, Minus, Plus, ShoppingBag } from 'lucide-react';
import {
  applyLineOffers,
  dishChoices,
  dishFromPrice,
  dishTag,
  lineName,
  MAX_LINE_QUANTITY,
  MAX_ORDER_LINES,
  ORDER_TYPE_LABEL,
  orderTotals,
  type OrderType,
  type PublicMenuDishDto,
  type PublicMenuDto,
  type PublicRestaurantDto,
} from '@scanzaa/shared';
import { VegMark } from '@/components/tenant/MenuParts';
import { TenantButton } from '@/components/tenant/TenantButton';
import { formatPrice } from '@/components/tenant/theme';
import { cn } from '@/lib/cn';
import { cartKey, splitKey } from '@/components/restaurant/OptionChooser';
import type { Cart } from './KioskApp';

type Props = {
  restaurant: PublicRestaurantDto;
  menu: PublicMenuDto;
  menuError: boolean;
  orderType: OrderType;
  cart: Cart;
  setCart: Dispatch<SetStateAction<Cart>>;
  showCart: boolean;
  setShowCart: (v: boolean) => void;
  placing: boolean;
  error: string | null;
  onPlace: (customerName: string) => void;
  onChangeType: () => void;
  onBack: () => void;
};

/** Pick dishes (left / top) and review the order (right panel in landscape, full-screen sheet in portrait). */
export function MenuScreen(p: Props) {
  const { restaurant, menu, cart, setCart } = p;
  const categories = menu.categories.filter((c) => c.dishes.length > 0);
  const [activeId, setActiveId] = useState<string | null>(null);
  const active = categories.find((c) => c.id === activeId) ?? categories[0];
  const price = (paise: number) => formatPrice(paise, restaurant.currency);

  const byId = useMemo(() => {
    const m = new Map<string, PublicMenuDishDto>();
    for (const c of menu.categories) for (const d of c.dishes) m.set(d.id, d);
    return m;
  }, [menu]);

  const lines = Object.entries(cart).flatMap(([key, quantity]) => {
    const { dishId, option } = splitKey(key);
    const dish = byId.get(dishId);
    if (!dish) return [];
    const choices = dishChoices(dish);
    const chosen = choices.find((c) => c.name === option);
    // A portion that no longer exists drops out of the order.
    if (choices.length && !chosen) return [];
    return [
      {
        key,
        dish,
        quantity,
        label: lineName(dish.name, option),
        unitPaise: chosen?.priceInPaise ?? dish.priceInPaise,
      },
    ];
  });
  const [choosing, setChoosing] = useState<PublicMenuDishDto | null>(null);
  const inCart = (dishId: string) =>
    lines.filter((l) => l.dish.id === dishId).reduce((n, l) => n + l.quantity, 0);
  const count = lines.reduce((n, l) => n + l.quantity, 0);
  // Offers (Prompt 31): the same price cuts / free items the server will apply to this order.
  const categoryOf = new Map<string, string>();
  for (const c of menu.categories) for (const d of c.dishes) categoryOf.set(d.id, c.id);
  const offered = applyLineOffers(
    lines.map((l) => ({
      dishId: l.dish.id,
      categoryId: categoryOf.get(l.dish.id) ?? '',
      quantity: l.quantity,
      unitPaise: l.unitPaise,
      name: l.label,
    })),
    menu.offers,
    new Date(),
  );
  const listSubtotal = lines.reduce((n, l) => n + l.unitPaise * l.quantity, 0);
  const savings = offered.savingsPaise;
  const subtotal = listSubtotal - savings;
  const { taxPaise, totalPaise } = orderTotals(
    subtotal,
    restaurant.taxPercent,
    restaurant.pricesIncludeTax,
  );

  const setQty = (id: string, qty: number) =>
    setCart((c) => {
      const next = { ...c };
      if (qty <= 0) delete next[id];
      else if (id in next || Object.keys(next).length < MAX_ORDER_LINES)
        next[id] = Math.min(qty, MAX_LINE_QUANTITY);
      return next;
    });

  if (p.menuError) {
    return (
      <div className="grid h-dvh place-items-center p-8 text-center">
        <div>
          <p className="font-(family-name:--t-font-heading) text-4xl font-bold">
            The menu didn’t load
          </p>
          <p className="mt-3 text-xl text-(--t-muted)">Please try again in a moment.</p>
          <TenantButton size="lg" className="mt-8 h-16 px-10 text-xl" onClick={p.onBack}>
            Go back
          </TenantButton>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-dvh min-h-0">
      {/* ----- menu ----- */}
      <section aria-label="Menu" className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-(--t-line) px-5 py-3">
          <button
            type="button"
            onClick={p.onBack}
            aria-label="Back"
            className="grid size-14 place-items-center rounded-xl text-(--t-muted) active:bg-(--t-surface)"
          >
            <ArrowLeft className="size-7" aria-hidden />
          </button>
          <h1 className="min-w-0 flex-1 truncate font-(family-name:--t-font-heading) text-2xl font-bold">
            {restaurant.name}
          </h1>
          <button
            type="button"
            onClick={p.onChangeType}
            className="h-12 rounded-full bg-(--t-primary-soft) px-5 text-lg font-semibold text-(--t-primary-soft-text)"
          >
            {ORDER_TYPE_LABEL[p.orderType]} · change
          </button>
        </header>

        {categories.length === 0 ? (
          <p className="m-auto p-8 text-center text-2xl text-(--t-muted)">
            The menu is being updated. Please order at the counter.
          </p>
        ) : (
          <>
            <nav aria-label="Categories" className="flex gap-3 overflow-x-auto px-5 py-4">
              {categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={c.id === active?.id}
                  onClick={() => setActiveId(c.id)}
                  className={cn(
                    'h-14 shrink-0 rounded-full px-7 text-xl font-semibold transition-colors',
                    c.id === active?.id
                      ? 'bg-(--t-primary) text-(--t-on-primary)'
                      : 'bg-(--t-surface) text-(--t-text) active:bg-(--t-primary-soft)',
                  )}
                >
                  {c.name}
                </button>
              ))}
            </nav>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6">
              <ul className="grid grid-cols-2 gap-4 landscape:grid-cols-3 @5xl:landscape:grid-cols-4">
                {active?.dishes.map((d) => (
                  <li key={d.id}>
                    <DishTile
                      dish={d}
                      qty={dishChoices(d).length ? inCart(d.id) : (cart[d.id] ?? 0)}
                      price={`${dishChoices(d).length ? 'from ' : ''}${price(dishFromPrice(d))}`}
                      onQty={(q) => setQty(d.id, q)}
                      onChoose={dishChoices(d).length ? () => setChoosing(d) : undefined}
                    />
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}

        {/* portrait: the order bar */}
        {count > 0 && (
          <div className="border-t border-(--t-line) bg-(--t-bg) p-4 landscape:hidden">
            <TenantButton
              size="lg"
              className="flex h-20 w-full items-center justify-between px-8 text-2xl"
              onClick={() => p.setShowCart(true)}
            >
              <span className="inline-flex items-center gap-3">
                <ShoppingBag className="size-7" aria-hidden /> View order · {count}{' '}
                {count === 1 ? 'item' : 'items'}
              </span>
              <span className="tabular-nums">{price(totalPaise)}</span>
            </TenantButton>
          </div>
        )}
      </section>

      {choosing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Choose for ${choosing.name}`}
          className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-6"
          onClick={() => setChoosing(null)}
        >
          <div
            className="w-full max-w-xl rounded-(--t-card-radius) bg-(--t-bg) p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="font-(family-name:--t-font-heading) text-3xl font-bold">
              {choosing.name}
            </h2>
            <p className="mt-1 text-xl text-(--t-muted)">
              {choosing.pricing === 'DRY_GRAVY' ? 'Dry or gravy?' : 'Choose one'}
            </p>
            <div className="mt-5 grid gap-3">
              {dishChoices(choosing).map((o) => (
                <button
                  key={o.name}
                  type="button"
                  onClick={() => {
                    const key = cartKey(choosing.id, o.name);
                    setQty(key, (cart[key] ?? 0) + 1);
                    setChoosing(null);
                  }}
                  className="flex h-20 items-center justify-between rounded-(--t-radius) border-2 border-(--t-line) bg-(--t-surface) px-6 text-2xl font-semibold active:border-(--t-primary) active:bg-(--t-primary-soft)"
                >
                  <span>{o.name}</span>
                  <span className="tabular-nums">{price(o.priceInPaise)}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setChoosing(null)}
              className="mt-4 h-14 w-full rounded-(--t-radius) text-xl font-medium text-(--t-muted)"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* ----- order panel ----- */}
      <aside
        aria-label="Your order"
        className={cn(
          'min-h-0 flex-col border-l border-(--t-line) bg-(--t-surface) landscape:flex landscape:w-[34%] landscape:max-w-xl',
          p.showCart
            ? 'flex portrait:fixed portrait:inset-0 portrait:z-40 portrait:border-0'
            : 'hidden',
        )}
      >
        <OrderPanel
          {...p}
          lines={lines}
          subtotal={subtotal}
          listSubtotal={listSubtotal}
          savings={savings}
          taxPaise={taxPaise}
          totalPaise={totalPaise}
          price={price}
          setQty={setQty}
        />
      </aside>
    </div>
  );
}

function DishTile({
  dish,
  qty,
  price,
  onQty,
  onChoose,
}: {
  dish: PublicMenuDishDto;
  qty: number;
  price: string;
  onQty: (q: number) => void;
  /** Dishes with choices open the chooser instead of a stepper. */
  onChoose?: (() => void) | undefined;
}) {
  const soldOut = !dish.isAvailable;
  const tag = dish.dishType === 'BOTH' ? null : dishTag(dish);
  return (
    <article
      className={cn(
        'flex h-full flex-col overflow-hidden rounded-(--t-card-radius) border border-(--t-line) bg-(--t-surface)',
        soldOut && 'opacity-60',
      )}
    >
      <div className="relative aspect-4/3 bg-(--t-primary-soft)">
        {dish.imageUrl ? (
          <Image
            src={dish.imageUrl}
            alt=""
            fill
            unoptimized
            sizes="30vw"
            className="object-cover"
          />
        ) : (
          <span
            aria-hidden
            className="absolute inset-0 grid place-items-center font-(family-name:--t-font-heading) text-6xl font-bold text-(--t-primary-soft-text) opacity-70"
          >
            {dish.name.trim().charAt(0).toUpperCase()}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <h2 className="flex items-start gap-2 font-(family-name:--t-font-heading) text-xl leading-snug font-semibold">
          <VegMark isVeg={dish.isVeg} className="mt-1.5 shrink-0" />
          <span className="min-w-0">{dish.name}</span>
        </h2>
        {tag && (
          <span className="self-start rounded-full bg-(--t-primary-soft) px-3 py-1 text-sm font-semibold text-(--t-primary-soft-text)">
            {tag}
          </span>
        )}
        <p className="mt-auto text-xl font-bold tabular-nums">{price}</p>
        {soldOut ? (
          <p className="grid h-14 place-items-center rounded-xl bg-(--t-bg) text-lg font-semibold text-(--t-muted)">
            Sold out
          </p>
        ) : onChoose ? (
          <TenantButton size="lg" className="h-14 w-full text-xl" onClick={onChoose}>
            {qty > 0 ? `Added ${qty} · add more` : 'Choose'}
          </TenantButton>
        ) : qty === 0 ? (
          <TenantButton size="lg" className="h-14 w-full text-xl" onClick={() => onQty(1)}>
            Add
          </TenantButton>
        ) : (
          <Stepper qty={qty} name={dish.name} onQty={onQty} />
        )}
      </div>
    </article>
  );
}

function Stepper({ qty, name, onQty }: { qty: number; name: string; onQty: (q: number) => void }) {
  return (
    <div className="flex h-14 items-center justify-between rounded-xl bg-(--t-primary-soft)">
      <button
        type="button"
        aria-label={`One less ${name}`}
        onClick={() => onQty(qty - 1)}
        className="grid size-14 place-items-center rounded-xl text-(--t-primary-soft-text) active:bg-(--t-primary)/20"
      >
        <Minus className="size-7" aria-hidden />
      </button>
      <span className="min-w-8 text-center text-2xl font-bold tabular-nums" aria-live="polite">
        {qty}
      </span>
      <button
        type="button"
        aria-label={`One more ${name}`}
        onClick={() => onQty(qty + 1)}
        disabled={qty >= MAX_LINE_QUANTITY}
        className="grid size-14 place-items-center rounded-xl text-(--t-primary-soft-text) active:bg-(--t-primary)/20 disabled:opacity-40"
      >
        <Plus className="size-7" aria-hidden />
      </button>
    </div>
  );
}

function OrderPanel({
  lines,
  listSubtotal,
  savings,
  taxPaise,
  totalPaise,
  price,
  setQty,
  restaurant,
  orderType,
  setShowCart,
  placing,
  error,
  onPlace,
}: Props & {
  lines: {
    key: string;
    dish: PublicMenuDishDto;
    quantity: number;
    label: string;
    unitPaise: number;
  }[];
  subtotal: number;
  listSubtotal: number;
  savings: number;
  taxPaise: number;
  totalPaise: number;
  price: (paise: number) => string;
  setQty: (id: string, q: number) => void;
}) {
  const [name, setName] = useState('');
  const soldOut = lines.filter((l) => !l.dish.isAvailable);
  const blocked = lines.length === 0 || soldOut.length > 0;
  return (
    <>
      <div className="flex items-center justify-between gap-3 border-b border-(--t-line) px-5 py-4">
        <h2 className="font-(family-name:--t-font-heading) text-3xl font-bold">Your order</h2>
        <button
          type="button"
          onClick={() => setShowCart(false)}
          className="h-12 rounded-xl px-4 text-lg font-semibold text-(--t-primary-text) landscape:hidden"
        >
          + Add more
        </button>
      </div>
      <p className="px-5 pt-3 text-lg text-(--t-muted)">{ORDER_TYPE_LABEL[orderType]}</p>

      <ul className="min-h-0 flex-1 divide-y divide-(--t-line) overflow-y-auto px-5">
        {lines.length === 0 && (
          <li className="py-10 text-center text-xl text-(--t-muted)">
            Nothing yet. Tap “Add” on a dish.
          </li>
        )}
        {lines.map(({ key, dish, quantity, label, unitPaise }) => (
          <li key={key} className="flex items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="text-xl leading-snug font-semibold">{label}</p>
              {dish.isAvailable ? (
                <p className="text-lg text-(--t-muted) tabular-nums">
                  {price(unitPaise * quantity)}
                </p>
              ) : (
                <p className="text-lg font-medium text-red-700">Sold out</p>
              )}
            </div>
            {dish.isAvailable ? (
              <div className="w-40 shrink-0">
                <Stepper qty={quantity} name={label} onQty={(q) => setQty(key, q)} />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setQty(key, 0)}
                className="h-12 shrink-0 rounded-xl bg-red-50 px-5 text-lg font-semibold text-red-800"
              >
                Remove
              </button>
            )}
          </li>
        ))}
      </ul>

      <div className="border-t border-(--t-line) bg-(--t-bg) px-5 py-4">
        <input
          value={name}
          maxLength={40}
          onChange={(e) => setName(e.target.value)}
          enterKeyHint="done"
          placeholder="Name for the order (optional)"
          aria-label="Name for the order (optional)"
          className="mb-3 h-12 w-full rounded-xl border-2 border-(--t-line) bg-(--t-surface) px-4 text-lg outline-none placeholder:text-(--t-muted) focus:border-(--t-primary)"
        />
        <dl className="space-y-1 text-lg">
          <div className="flex justify-between text-(--t-muted)">
            <dt>Subtotal</dt>
            <dd className="tabular-nums">{price(listSubtotal)}</dd>
          </div>
          {savings > 0 && (
            <div className="flex justify-between font-semibold text-green-800">
              <dt>Offers</dt>
              <dd className="tabular-nums">−{price(savings)}</dd>
            </div>
          )}
          {taxPaise > 0 && (
            <div className="flex justify-between text-(--t-muted)">
              <dt>GST{restaurant.pricesIncludeTax ? ' (included)' : ''}</dt>
              <dd className="tabular-nums">{price(taxPaise)}</dd>
            </div>
          )}
          <div className="flex justify-between pt-1 text-3xl font-bold">
            <dt>Total</dt>
            <dd className="tabular-nums">{price(totalPaise)}</dd>
          </div>
        </dl>
        {error && (
          <p
            role="alert"
            className="mt-3 rounded-xl bg-red-50 p-3 text-lg font-medium text-red-800"
          >
            {error}
          </p>
        )}
        {soldOut.length > 0 && (
          <p className="mt-3 text-lg font-medium text-red-700">
            Please remove the sold-out dishes.
          </p>
        )}
        <TenantButton
          size="lg"
          className="mt-3 h-20 w-full text-2xl"
          disabled={blocked || placing}
          onClick={() => onPlace(name.trim())}
        >
          {placing ? 'Placing your order…' : 'Place order'}
        </TenantButton>
        <p className="mt-2 text-center text-base text-(--t-muted)">You pay at the counter.</p>
      </div>
    </>
  );
}
