'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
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

/** Header (56–64 px) + category bar (61 px): where a section heading lands (matches scroll-mt-32). */
const STICKY_OFFSET = 128;

/**
 * The live menu. Rendered on the server with the menu as props (so it shows before any JS runs), then:
 * sticky category tabs with scroll-spy, veg filter, search, sold-out changes over the socket, and — at a table —
 * the dish sheet + cart (or "Call waiter" in waiter-only restaurants).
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

  // ---- filters ----
  const [query, setQuery] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const categories = useMemo(() => {
    const q = query.trim().toLowerCase();
    return menu.categories
      .map((c) => ({
        ...c,
        dishes: c.dishes
          .map((d) => ({ ...d, isAvailable: availability.get(d.id) ?? d.isAvailable }))
          .filter(
            (d) =>
              (!vegOnly || d.isVeg) &&
              (!q ||
                d.name.toLowerCase().includes(q) ||
                (d.description ?? '').toLowerCase().includes(q)),
          ),
      }))
      .filter((c) => c.dishes.length > 0);
  }, [menu, availability, query, vegOnly]);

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

  // ---- scroll-spy ----
  const [activeId, setActiveId] = useState<string | undefined>(categories[0]?.id);
  const navRef = useRef<HTMLDivElement>(null);
  const ids = useMemo(() => categories.map((c) => c.id), [categories]);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      let current = ids[0];
      for (const id of ids) {
        const el = document.getElementById(`cat-${id}`);
        if (el && el.getBoundingClientRect().top <= STICKY_OFFSET + 8) current = id;
      }
      // At the very bottom the last (short) section may never reach the top: treat it as active.
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
        current = ids[ids.length - 1];
      }
      setActiveId(current);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [ids]);
  // Keep the active tab visible in the sideways-scrolling bar (without moving the page).
  useEffect(() => {
    const nav = navRef.current;
    const tab = nav?.querySelector<HTMLElement>(`[data-cat="${activeId}"]`);
    if (!nav || !tab) return;
    const left = tab.offsetLeft - nav.clientWidth / 2 + tab.clientWidth / 2;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    nav.scrollTo({ left, behavior: reduce ? 'auto' : 'smooth' });
  }, [activeId]);

  const onAdd = useCallback(
    (dish: PublicMenuDishDto) => {
      setOpenDish(dish);
      recordDishView(slug, dish.id); // anonymous count for the Scanzaa team (Prompt 33)
    },
    [slug],
  );

  const filtered = query.trim() !== '' || vegOnly;

  return (
    <div className="pb-4">
      {/* Category tabs (sticky under the header) */}
      <nav
        aria-label="Menu categories"
        className="sticky top-14 z-[5] border-b border-(--t-line) bg-(--t-bg)/95 backdrop-blur @3xl:top-16"
      >
        <div
          ref={navRef}
          className="mx-auto flex max-w-6xl gap-2 overflow-x-auto px-4 py-3 [scrollbar-width:none] @3xl:px-8"
        >
          {categories.map((c) => (
            <a
              key={c.id}
              href={`#cat-${c.id}`}
              data-cat={c.id}
              onClick={() => setActiveId(c.id)}
              aria-current={c.id === activeId ? 'true' : undefined}
              className={cn(
                'inline-flex h-9 shrink-0 items-center rounded-full px-4 text-sm font-medium transition-colors',
                'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--t-primary)',
                c.id === activeId
                  ? 'bg-(--t-primary) text-(--t-on-primary)'
                  : 'bg-(--t-surface) text-(--t-text) hover:bg-(--t-primary-soft)',
              )}
            >
              {c.name}
            </a>
          ))}
          {categories.length === 0 && (
            <span className="h-9 py-2 text-sm text-(--t-muted)">No matching dishes</span>
          )}
        </div>
      </nav>

      <div className="mx-auto max-w-6xl px-4 @3xl:px-8">
        {!atTable && table !== undefined && <ScanNotice channels={restaurant} className="mt-4" />}

        {/* Search + veg filter */}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <div className="relative min-w-0 flex-1 basis-56">
            <label htmlFor="menu-search" className="sr-only">
              Search the menu
            </label>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-(--t-muted)"
              aria-hidden
            />
            <input
              id="menu-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search dishes"
              autoComplete="off"
              className="h-11 w-full rounded-full border border-(--t-line) bg-(--t-surface) pr-4 pl-9 text-base placeholder:text-(--t-muted) focus:outline-2 focus:outline-(--t-primary) [&::-webkit-search-cancel-button]:hidden"
            />
          </div>
          {theme.layout.showVegFilter && (
            <label className="inline-flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full border border-(--t-line) bg-(--t-surface) px-4 text-sm font-medium has-[:checked]:border-green-700 has-[:checked]:bg-green-50 has-[:checked]:text-green-900 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-(--t-primary)">
              <input
                type="checkbox"
                className="sr-only"
                checked={vegOnly}
                onChange={(e) => setVegOnly(e.target.checked)}
              />
              <VegMark isVeg />
              Veg only
            </label>
          )}
        </div>

        <p className="sr-only" aria-live="polite">
          {filtered ? `${categories.reduce((n, c) => n + c.dishes.length, 0)} dishes shown` : ''}
          {announcement}
        </p>

        {categories.length === 0 ? (
          <div className="py-16 text-center">
            <p className="font-medium">No dishes match your search.</p>
            <TenantButton
              className="mt-4"
              onClick={() => {
                setQuery('');
                setVegOnly(false);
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
