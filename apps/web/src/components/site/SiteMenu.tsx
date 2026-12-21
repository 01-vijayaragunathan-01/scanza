'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, ChevronRight, Search, X } from 'lucide-react';
import {
  lineName,
  type PublicMenuDishDto,
  type PublicMenuDto,
  type PublicRestaurantDto,
} from '@scanzaa/shared';
import { CartBar, MenuSection, VegMark } from '@/components/tenant/MenuParts';
import { TenantButton } from '@/components/tenant/TenantButton';
import { cn } from '@/lib/cn';
import { useSocketEvent, useSocketRoom } from '@/lib/socket';
import { CartSheet } from './CartSheet';
import { DishSheet } from './DishSheet';
import { CallWaiterButton } from './TableBits';
import { useCart, useCartStore, useTable } from './store';
import { recordDishView } from './views';
import { ScanNotice } from './ScanNotice';

type Diet = 'all' | 'veg' | 'nonveg';

/**
 * The live menu (SCANZAA.md Prompt 34: mobile first). First the categories as a grid of tiles with item counts;
 * a tile opens that category's dishes (`?c=` in the address, so the phone's back button returns to the grid) with
 * search and All / Veg only / Non-veg. Searching from the grid looks through the whole menu. Sold-out changes arrive
 * over the socket; at a table the dish sheet and cart take orders (or "Call waiter" in waiter-only restaurants).
 */
export function SiteMenu({
  restaurant,
  menu,
}: {
  restaurant: PublicRestaurantDto;
  menu: PublicMenuDto;
}) {
  const { slug, theme, currency, qrOrdering, waiterOrdering } = restaurant;
  const table = useTable(slug);
  const atTable = !!table;
  const canOrder = atTable && qrOrdering;

  // ---- live availability (the server copy can be up to 30 s old) ----
  const [availability, setAvailability] = useState(() => {
    const m = new Map<string, boolean>();
    for (const c of menu.categories) for (const d of c.dishes) m.set(d.id, d.isAvailable);
    return m;
  });
  useSocketRoom('join:menu', { slug });
  useSocketEvent('dish:availability', (e) => {
    setAvailability((prev) => {
      if (!prev.has(e.dishId) || prev.get(e.dishId) === e.isAvailable) return prev;
      return new Map(prev).set(e.dishId, e.isAvailable);
    });
  });

  // ---- where we are: the grid, or one category ----
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const catId = params.get('c');
  const openCategory = (id: string | null) => {
    setQuery('');
    router.push(id ? `${pathname}?c=${encodeURIComponent(id)}` : pathname, { scroll: false });
    window.scrollTo({ top: 0 });
  };
  // A menu with one category has nothing to choose between: show its dishes straight away.
  const only = menu.categories.length === 1 ? menu.categories[0]! : null;
  const current = menu.categories.find((c) => c.id === catId) ?? only;

  // ---- filters ----
  const [query, setQuery] = useState('');
  const [diet, setDiet] = useState<Diet>('all');
  const categories = useMemo(() => {
    const q = query.trim().toLowerCase();
    return menu.categories
      .filter((c) => !current || c.id === current.id)
      .map((c) => ({
        ...c,
        dishes: c.dishes
          .map((d) => ({ ...d, isAvailable: availability.get(d.id) ?? d.isAvailable }))
          .filter(
            (d) =>
              (diet === 'all' || (diet === 'veg' ? d.isVeg : !d.isVeg)) &&
              (!q ||
                d.name.toLowerCase().includes(q) ||
                (d.description ?? '').toLowerCase().includes(q)),
          ),
      }))
      .filter((c) => c.dishes.length > 0);
  }, [menu, availability, query, diet, current]);

  // ---- cart ----
  const { lines, count, subtotalPaise } = useCart(table?.qrToken);
  const add = useCartStore((s) => s.add);
  const sync = useCartStore((s) => s.sync);
  const cartCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of lines) m.set(l.dishId, (m.get(l.dishId) ?? 0) + l.quantity);
    return m;
  }, [lines]);
  useEffect(() => {
    if (!table) return;
    const dishes = new Map<string, PublicMenuDishDto>();
    for (const c of menu.categories) for (const d of c.dishes) dishes.set(d.id, d);
    sync(table.qrToken, dishes);
  }, [menu, table, sync]);

  // dish → category, for offers on whole categories (Prompt 31)
  const categoryOf = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of menu.categories) for (const d of c.dishes) m.set(d.id, c.id);
    return m;
  }, [menu]);
  const [openDish, setOpenDish] = useState<PublicMenuDishDto | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [announcement, setAnnouncement] = useState('');

  const onAdd = useCallback(
    (dish: PublicMenuDishDto) => {
      setOpenDish(dish);
      recordDishView(slug, dish.id); // anonymous count for the Scanzaa team (Prompt 33)
    },
    [slug],
  );

  const filtered = query.trim() !== '' || diet !== 'all';
  const showGrid = !current && query.trim() === '';
  const dishTotal = categories.reduce((n, c) => n + c.dishes.length, 0);

  return (
    <div className="pb-4">
      <div className="mx-auto max-w-3xl px-4 @3xl:px-8">
        {!atTable && table !== undefined && <ScanNotice channels={restaurant} className="mt-4" />}

        {current ? (
          <div className="mt-4">
            {!only && (
              <button
                type="button"
                onClick={() => openCategory(null)}
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-(--t-line) px-4 text-sm font-medium"
              >
                <ArrowLeft className="size-4" aria-hidden /> All categories
              </button>
            )}
            <h1 className="mt-4 flex items-center gap-2 font-(family-name:--t-font-heading) text-3xl font-bold">
              {current.name}
              <span className="rounded-full bg-(--t-primary-soft) px-2.5 py-0.5 text-sm font-semibold text-(--t-primary-soft-text)">
                {current.dishes.length} {current.dishes.length === 1 ? 'dish' : 'dishes'}
              </span>
            </h1>
          </div>
        ) : (
          <div className="mt-4">
            <h1 className="font-(family-name:--t-font-heading) text-3xl font-bold">Our menu</h1>
            <p className="mt-1 text-sm text-(--t-muted)">Pick a category, or search every dish.</p>
          </div>
        )}

        <div className="relative mt-4">
          <label htmlFor="menu-search" className="sr-only">
            {current ? `Search dishes in ${current.name}` : 'Search the menu'}
          </label>
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-(--t-muted)"
            aria-hidden
          />
          <input
            id="menu-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={current ? `Search in ${current.name}…` : 'Search dishes…'}
            autoComplete="off"
            className="h-12 w-full rounded-(--t-card-radius) border border-(--t-line) bg-(--t-surface) pr-4 pl-10 text-base placeholder:text-(--t-muted) focus:outline-2 focus:outline-(--t-primary) [&::-webkit-search-cancel-button]:hidden"
          />
        </div>

        {theme.layout.showVegFilter && !showGrid && (
          <div role="radiogroup" aria-label="Diet" className="mt-3 flex gap-2 overflow-x-auto">
            {(
              [
                ['all', 'All items'],
                ['veg', 'Veg only'],
                ['nonveg', 'Non-veg'],
              ] as const
            ).map(([v, label]) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={diet === v}
                onClick={() => setDiet(v)}
                className={cn(
                  'inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors',
                  diet === v
                    ? 'border-(--t-text) bg-(--t-text) text-(--t-bg)'
                    : 'border-(--t-line) bg-(--t-surface)',
                )}
              >
                {v !== 'all' && <VegMark isVeg={v === 'veg'} />}
                {label}
              </button>
            ))}
          </div>
        )}

        <p className="sr-only" aria-live="polite">
          {filtered ? `${dishTotal} dishes shown` : ''}
          {announcement}
        </p>

        {showGrid ? (
          <ul className="mt-5 grid grid-cols-2 gap-3 @2xl:grid-cols-3">
            {menu.categories.map((c) => {
              const photo = c.dishes.find((d) => d.imageUrl)?.imageUrl;
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => openCategory(c.id)}
                    className="t-card flex h-full w-full items-center gap-3 p-3 text-left focus-visible:outline-2 focus-visible:outline-(--t-primary)"
                  >
                    <span className="relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-xl bg-(--t-primary-soft)">
                      {photo ? (
                        <Image
                          src={photo}
                          alt=""
                          fill
                          unoptimized
                          sizes="56px"
                          className="object-cover"
                        />
                      ) : (
                        <span
                          aria-hidden
                          className="font-(family-name:--t-font-heading) text-2xl font-bold text-(--t-primary-soft-text)"
                        >
                          {c.name.trim().charAt(0).toUpperCase()}
                        </span>
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold leading-tight">{c.name}</span>
                      <span className="mt-1 inline-block rounded-full bg-(--t-primary-soft) px-2 py-0.5 text-xs font-medium text-(--t-primary-soft-text)">
                        {c.dishes.length} {c.dishes.length === 1 ? 'item' : 'items'}
                      </span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-(--t-muted)" aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        ) : categories.length === 0 ? (
          <div className="py-16 text-center">
            <p className="font-medium">No dishes match.</p>
            <TenantButton
              className="mt-4"
              onClick={() => {
                setQuery('');
                setDiet('all');
              }}
            >
              <X className="size-4" aria-hidden /> Clear filters
            </TenantButton>
          </div>
        ) : (
          <div className="mt-6 space-y-10">
            {categories.map((c) => (
              <MenuSection
                key={c.id}
                {...c}
                // Inside one category its name is already the page title (kept for screen readers).
                hideHeading={!!current}
                menuStyle={theme.layout.menuStyle}
                currency={currency}
                canOrder={canOrder}
                onAdd={onAdd}
                cartCounts={cartCounts}
                offers={menu.offers}
              />
            ))}
          </div>
        )}
      </div>

      {canOrder && count > 0 && (
        <CartBar
          count={count}
          totalPaise={subtotalPaise}
          currency={currency}
          onClick={() => setCartOpen(true)}
        />
      )}
      {atTable && !qrOrdering && waiterOrdering && table && (
        <div className="pointer-events-none sticky bottom-0 z-10 flex justify-center px-4 pt-2 pb-4">
          <CallWaiterButton
            table={table}
            className="pointer-events-auto w-full max-w-md justify-center shadow-lg"
          />
        </div>
      )}

      {/* Browsing guests (no table) open dishes to read about them; ordering needs a table. */}
      {!(canOrder && table) && (
        <DishSheet
          key={openDish?.id ?? 'none'}
          dish={
            openDish ? { ...openDish, isAvailable: availability.get(openDish.id) ?? false } : null
          }
          currency={currency}
          canOrder={false}
          offers={menu.offers}
          categoryId={openDish ? (categoryOf.get(openDish.id) ?? '') : ''}
          onClose={() => setOpenDish(null)}
          onAdd={() => setOpenDish(null)}
        />
      )}
      {canOrder && table && (
        <>
          <DishSheet
            key={openDish?.id ?? 'none'}
            dish={
              openDish ? { ...openDish, isAvailable: availability.get(openDish.id) ?? false } : null
            }
            currency={currency}
            canOrder
            offers={menu.offers}
            categoryId={openDish ? (categoryOf.get(openDish.id) ?? '') : ''}
            onClose={() => setOpenDish(null)}
            onAdd={(dish, quantity, note, option) => {
              add(table.qrToken, {
                dishId: dish.id,
                option: option?.name,
                name: dish.name,
                isVeg: dish.isVeg,
                pricePaise: option?.priceInPaise ?? dish.priceInPaise,
                note,
                quantity,
              });
              setAnnouncement(
                `Added ${quantity} × ${lineName(dish.name, option?.name)} to your order.`,
              );
              setOpenDish(null);
            }}
          />
          <CartSheet
            open={cartOpen}
            onClose={() => setCartOpen(false)}
            slug={slug}
            table={table}
            currency={currency}
            taxPercent={restaurant.taxPercent}
            pricesIncludeTax={restaurant.pricesIncludeTax}
            availability={availability}
            offers={menu.offers}
            categoryOf={categoryOf}
          />
        </>
      )}
    </div>
  );
}
