'use client';

import { useMemo, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Minus, Plus } from 'lucide-react';
import {
  dishChoices,
  dishFromPrice,
  lineName,
  MAX_LINE_QUANTITY,
  MAX_ORDER_LINES,
  orderTotals,
  type CreateStaffOrderInput,
  type DishDto,
  type MenuCategoryDto,
  type OrderDto,
  type TableDto,
  orderPlaceLabel,
} from '@scanzaa/shared';
import { VegMark } from '@/components/tenant/MenuParts';
import { Button } from '@/components/ui/Button';
import { Drawer } from '@/components/ui/Drawer';
import { Input } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/Skeleton';
import { Textarea } from '@/components/ui/Textarea';
import { apiGet, apiPost } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatPrice, plural } from '@/lib/format';
import { useSocketEvent } from '@/lib/socket';
import { toast } from '@/lib/toast';
import { cartKey, OptionChooser, splitKey } from '../OptionChooser';
import { fetchAll } from './useLiveOrders';

const ALL = 'all';

/** Waiter mode: pick dishes for a table → POST /restaurants/:rid/orders (starts ACCEPTED, goes to the kitchen). */
export function OrderPicker({
  restaurantId,
  table,
  taxPercent,
  pricesIncludeTax = false,
  onClose,
  onPlaced,
}: {
  restaurantId: string;
  /** null = closed */
  table: TableDto | null;
  taxPercent: number;
  pricesIncludeTax?: boolean;
  onClose: () => void;
  onPlaced: (order: OrderDto) => void;
}) {
  const base = `/restaurants/${restaurantId}`;
  const open = table !== null;
  const dishesKey = ['r', restaurantId, 'dishes', 'all'] as const;
  const dishes = useQuery({
    queryKey: dishesKey,
    queryFn: () => fetchAll<DishDto>(`${base}/dishes`),
    enabled: open,
  });
  const categories = useQuery({
    queryKey: ['r', restaurantId, 'categories'],
    queryFn: () => apiGet<MenuCategoryDto[]>(`${base}/categories`),
    enabled: open,
  });
  // Sold-out changes while the picker is open.
  const [soldOut, setSoldOut] = useState<Record<string, boolean>>({});
  useSocketEvent('dish:availability', (e) => {
    if (e.restaurantId === restaurantId) setSoldOut((s) => ({ ...s, [e.dishId]: !e.isAvailable }));
  });

  const [qty, setQty] = useState<Record<string, number>>({});
  const [note, setNote] = useState('');
  const [search, setSearch] = useState('');
  const [cat, setCat] = useState(ALL);

  const visibleCats = useMemo(
    () =>
      (categories.data ?? []).filter((c) => c.isActive).sort((a, b) => a.sortOrder - b.sortOrder),
    [categories.data],
  );
  const activeCatIds = useMemo(() => new Set(visibleCats.map((c) => c.id)), [visibleCats]);
  const available = (d: DishDto) => (d.id in soldOut ? !soldOut[d.id] : d.isAvailable);
  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    const order = new Map(visibleCats.map((c, i) => [c.id, i]));
    return (dishes.data ?? [])
      .filter((d) => activeCatIds.has(d.categoryId))
      .filter(
        (d) => (cat === ALL || d.categoryId === cat) && (!q || d.name.toLowerCase().includes(q)),
      )
      .sort(
        (a, b) =>
          (order.get(a.categoryId) ?? 0) - (order.get(b.categoryId) ?? 0) ||
          a.sortOrder - b.sortOrder,
      );
  }, [dishes.data, visibleCats, activeCatIds, search, cat]);

  const byId = useMemo(() => new Map((dishes.data ?? []).map((d) => [d.id, d])), [dishes.data]);
  // Keys are dish + option ("Chicken Tikka · Half" and "· Full" are separate lines).
  const lines = Object.entries(qty).filter(([, n]) => n > 0);
  const priceOf = (key: string) => {
    const { dishId, option } = splitKey(key);
    const d = byId.get(dishId);
    if (!d) return 0;
    return dishChoices(d).find((c) => c.name === option)?.priceInPaise ?? d.priceInPaise;
  };
  const count = lines.reduce((n, [, q]) => n + q, 0);
  const subtotal = lines.reduce((n, [key, q]) => n + priceOf(key) * q, 0);
  const blocked = lines.some(([key]) => {
    const d = byId.get(splitKey(key).dishId);
    return !d || !available(d);
  });
  const [choosing, setChoosing] = useState<DishDto | null>(null);
  const linesOf = (dishId: string) => lines.filter(([key]) => splitKey(key).dishId === dishId);

  const change = (id: string, delta: number) =>
    setQty((s) => {
      const next = Math.max(0, Math.min(MAX_LINE_QUANTITY, (s[id] ?? 0) + delta));
      if (next > 0 && !s[id] && Object.values(s).filter((n) => n > 0).length >= MAX_ORDER_LINES)
        return s;
      return { ...s, [id]: next };
    });

  const reset = () => {
    setQty({});
    setNote('');
    setSearch('');
    setCat(ALL);
  };
  const close = () => {
    reset();
    onClose();
  };

  const place = useMutation({
    mutationFn: () => {
      const body: CreateStaffOrderInput = {
        tableId: table!.id,
        items: lines.map(([key, quantity]) => {
          const { dishId, option } = splitKey(key);
          return { dishId, quantity, ...(option ? { option } : {}) };
        }),
        ...(note.trim() ? { note: note.trim() } : {}),
      };
      return apiPost<OrderDto>(`${base}/orders`, body);
    },
    onSuccess: (order) => {
      toast.success(
        `Order #${order.orderNumber} for ${orderPlaceLabel(order)} sent to the kitchen`,
      );
      onPlaced(order);
      close();
    },
    onError: (err) => toast.error(err),
  });

  return (
    <Drawer
      open={open}
      onClose={close}
      size="lg"
      title={table ? `New order · ${table.label}` : 'New order'}
      footer={
        <div className="w-full space-y-3">
          <Textarea
            label="Note for the kitchen"
            rows={2}
            maxLength={300}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional, e.g. no onion in the curry"
          />
          <Button
            size="lg"
            className="w-full justify-between"
            disabled={count === 0 || blocked}
            loading={place.isPending}
            onClick={() => place.mutate()}
          >
            <span>{count === 0 ? 'Add dishes' : `Place order · ${plural(count, 'item')}`}</span>
            {count > 0 && (
              <span className="tabular-nums">
                {formatPrice(orderTotals(subtotal, taxPercent, pricesIncludeTax).totalPaise)}
              </span>
            )}
          </Button>
          {blocked && (
            <p className="text-sm text-danger" role="alert">
              A dish you picked just sold out. Set it to 0 to continue.
            </p>
          )}
        </div>
      }
    >
      <Input
        type="search"
        aria-label="Find a dish"
        placeholder="Find a dish"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <div
        className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1"
        role="group"
        aria-label="Category"
      >
        {[{ id: ALL, name: 'All' }, ...visibleCats].map((c) => (
          <Button
            key={c.id}
            size="sm"
            variant={cat === c.id ? 'primary' : 'outline'}
            aria-pressed={cat === c.id}
            className="shrink-0 rounded-full"
            onClick={() => setCat(c.id)}
          >
            {c.name}
          </Button>
        ))}
      </div>

      {dishes.isPending || categories.isPending ? (
        <Skeleton className="mt-4 h-64" />
      ) : list.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">No dishes match.</p>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {list.map((d) => {
            const choices = dishChoices(d);
            const n = linesOf(d.id).reduce((t, [, q]) => t + q, 0);
            const ok = available(d);
            return (
              <li
                key={d.id}
                className={cn('flex items-center gap-3 py-2.5', !ok && n === 0 && 'opacity-60')}
              >
                <VegMark isVeg={d.isVeg} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{d.name}</p>
                  <p className="text-sm text-muted tabular-nums">
                    {choices.length > 0 && 'from '}
                    {formatPrice(dishFromPrice(d))}
                    {!ok && <span className="ml-2 font-medium text-danger">Sold out</span>}
                  </p>
                  {choices.length > 0 && linesOf(d.id).length > 0 && (
                    <ul className="mt-1.5 flex flex-col gap-1">
                      {linesOf(d.id).map(([key, q]) => (
                        <li key={key} className="flex items-center gap-2 text-sm">
                          <span className="min-w-0 flex-1 truncate text-ink">
                            {splitKey(key).option}
                          </span>
                          <Button
                            size="icon"
                            variant="outline"
                            className="size-8"
                            onClick={() => change(key, -1)}
                            aria-label={`One less ${lineName(d.name, splitKey(key).option)}`}
                          >
                            <Minus />
                          </Button>
                          <span className="w-6 text-center font-semibold tabular-nums">{q}</span>
                          <Button
                            size="icon"
                            variant="outline"
                            className="size-8"
                            onClick={() => change(key, 1)}
                            disabled={!ok || q >= MAX_LINE_QUANTITY}
                            aria-label={`One more ${lineName(d.name, splitKey(key).option)}`}
                          >
                            <Plus />
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div
                  className="flex items-center gap-1"
                  role="group"
                  aria-label={`Quantity of ${d.name}`}
                >
                  {n > 0 && choices.length === 0 && (
                    <>
                      <Button
                        size="icon"
                        variant="outline"
                        className="size-9"
                        onClick={() => change(d.id, -1)}
                        aria-label={`One less ${d.name}`}
                      >
                        <Minus />
                      </Button>
                      <span
                        className="w-7 text-center font-semibold tabular-nums"
                        aria-live="polite"
                      >
                        {n}
                      </span>
                    </>
                  )}
                  <Button
                    size="icon"
                    variant={n > 0 ? 'primary' : 'outline'}
                    className="size-9"
                    onClick={() => (choices.length ? setChoosing(d) : change(d.id, 1))}
                    disabled={!ok || (choices.length === 0 && n >= MAX_LINE_QUANTITY)}
                    aria-label={`Add ${d.name}`}
                  >
                    <Plus />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <OptionChooser
        dish={choosing}
        options={choosing ? dishChoices(choosing) : []}
        onClose={() => setChoosing(null)}
        onPick={(o) => {
          if (choosing) change(cartKey(choosing.id, o.name), 1);
          setChoosing(null);
        }}
      />
    </Drawer>
  );
}
