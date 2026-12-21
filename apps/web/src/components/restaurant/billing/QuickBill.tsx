'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowLeft, Minus, Plus, Search, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import {
  applyLineOffers,
  orderDiscountFor,
  dishChoices,
  dishFromPrice,
  lineName,
  computeBillTotals,
  Permission,
  type AddBillItemInput,
  type BillDto,
  type BillMenuDto,
  type QuickBillInput,
  type RestaurantBillingDto,
} from '@scanzaa/shared';
import { PageHeader } from '@/components/dashboard/ComingSoon';
import { useTables } from '@/components/restaurant/live/useLiveOrders';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Skeleton } from '@/components/ui/Skeleton';
import { Switch } from '@/components/ui/Switch';
import { apiGet, apiPost, getErrorMessage } from '@/lib/api';
import { usePermission } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { formatPrice, plural } from '@/lib/format';
import { toast } from '@/lib/toast';
import { cartKey, OptionChooser, splitKey } from '../OptionChooser';
import { billingKey } from './BillingSettings';

type Cart = Map<string, number>;
const ALL = 'all';

/**
 * /r/[restaurantId]/billing/new — the counter quick bill (Prompt 25): a walk-in or phone order. Pick dishes, choose
 * dine in (optionally at a table) or takeaway, and Create bill. It becomes a counter order and its bill, ready to
 * print and settle on the bill screen.
 */
export function QuickBill({ restaurantId }: { restaurantId: string }) {
  const router = useRouter();
  const canAdjust = usePermission(Permission.BILLING_ADJUST, restaurantId);
  const menu = useQuery({
    queryKey: ['r', restaurantId, 'bill-menu'],
    queryFn: () => apiGet<BillMenuDto>(`/restaurants/${restaurantId}/bills/menu`),
    staleTime: 60_000,
  });
  const settings = useQuery({
    queryKey: billingKey(restaurantId),
    queryFn: () => apiGet<RestaurantBillingDto>(`/restaurants/${restaurantId}/billing`),
    staleTime: 5 * 60_000,
  });
  const tables = useTables(restaurantId);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState(ALL);
  const [cart, setCart] = useState<Cart>(new Map());
  const [customs, setCustoms] = useState<AddBillItemInput[]>([]);
  const [orderType, setOrderType] = useState<'DINE_IN' | 'TAKEAWAY'>('TAKEAWAY');
  const [tableId, setTableId] = useState('');
  const [sendToKitchen, setSendToKitchen] = useState(true);
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');

  const dishes = useMemo(
    () =>
      (menu.data?.categories ?? []).flatMap((c) =>
        c.dishes.map((d) => ({ ...d, categoryId: c.id, categoryName: c.name })),
      ),
    [menu.data],
  );
  const byId = useMemo(() => new Map(dishes.map((d) => [d.id, d])), [dishes]);
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dishes.filter(
      (d) =>
        (category === ALL || d.categoryId === category) && (!q || d.name.toLowerCase().includes(q)),
    );
  }, [dishes, category, search]);

  // One line per dish and option; a portion's price comes from its option.
  const lines = [...cart.entries()].flatMap(([key, quantity]) => {
    const { dishId, option } = splitKey(key);
    const d = byId.get(dishId);
    if (!d) return [];
    const chosen = dishChoices(d).find((c) => c.name === option);
    return [
      {
        ...d,
        key,
        option,
        lineLabel: lineName(d.name, option),
        priceInPaise: chosen?.priceInPaise ?? d.priceInPaise,
        quantity,
      },
    ];
  });
  const inCart = (dishId: string) =>
    lines.filter((l) => l.id === dishId).reduce((n, l) => n + l.quantity, 0);
  const [choosing, setChoosing] = useState<(typeof dishes)[number] | null>(null);
  const count = lines.reduce((n, l) => n + l.quantity, 0);
  // Offers (Prompt 31), worked out as the server will: line offers, then the best bill discount.
  const now = new Date();
  const offers = menu.data?.offers ?? [];
  const offered = applyLineOffers(
    lines.map((l) => ({
      dishId: l.id,
      categoryId: l.categoryId,
      quantity: l.quantity,
      unitPaise: l.priceInPaise,
      name: l.lineLabel,
    })),
    offers,
    now,
  );
  const listSubtotal = lines.reduce((n, l) => n + l.priceInPaise * l.quantity, 0);
  const subtotalPaise =
    listSubtotal -
    offered.savingsPaise +
    customs.reduce((n, c) => n + c.unitPricePaise * c.quantity, 0);
  const billOffer = orderDiscountFor(subtotalPaise, offers, now);
  const totals = computeBillTotals({
    subtotalPaise,
    offerDiscountPaise: billOffer?.amountPaise ?? 0,
    discount: null,
    taxPercent: settings.data?.restaurant.taxPercent ?? 0,
    pricesIncludeTax: settings.data?.pricesIncludeTax ?? false,
  });

  const addKey = (key: string) =>
    setCart((c) => new Map(c).set(key, Math.min(50, (c.get(key) ?? 0) + 1)));
  const add = (d: (typeof dishes)[number]) =>
    dishChoices(d).length > 0 ? setChoosing(d) : addKey(cartKey(d.id));
  const setQty = (id: string, qty: number) =>
    setCart((c) => {
      const next = new Map(c);
      if (qty <= 0) next.delete(id);
      else next.set(id, Math.min(50, qty));
      return next;
    });

  const create = useMutation({
    mutationFn: (print: boolean) => {
      const body: QuickBillInput = {
        orderType,
        sendToKitchen,
        items: lines.map((l) => ({
          dishId: l.id,
          quantity: l.quantity,
          ...(l.option ? { option: l.option } : {}),
        })),
        ...(customs.length > 0 ? { customItems: customs } : {}),
        ...(orderType === 'DINE_IN' && tableId ? { tableId } : {}),
        ...(guestName.trim() ? { customerName: guestName.trim() } : {}),
        ...(guestPhone.trim() ? { customerPhone: guestPhone.trim() } : {}),
      };
      return apiPost<BillDto>(`/restaurants/${restaurantId}/bills/quick`, body).then((b) => ({
        b,
        print,
      }));
    },
    onSuccess: ({ b, print }) => {
      toast.success(`Bill ${b.number} created`);
      router.push(`/r/${restaurantId}/billing/${b.id}${print ? '?print=1' : ''}`);
    },
    onError: (err) => toast.error(err),
  });

  const tableOptions = [
    { value: '', label: 'No table (counter)' },
    ...(tables.data ?? [])
      .filter((t) => t.isActive)
      .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }))
      .map((t) => ({ value: t.id, label: t.label })),
  ];
  const ready = lines.length > 0 && !create.isPending;

  return (
    <>
      <PageHeader
        title="Quick bill"
        description="A walk-in or phone order: pick the dishes, then create the bill."
        actions={
          <Button variant="outline" asChild>
            <Link href={`/r/${restaurantId}/billing`}>
              <ArrowLeft aria-hidden /> Billing
            </Link>
          </Button>
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <section aria-label="Menu" className="min-w-0 space-y-4">
          <Input
            label="Find a dish"
            placeholder="Type to search…"
            leading={<Search className="size-4" aria-hidden />}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {menu.data && menu.data.categories.length > 1 && (
            <div role="group" aria-label="Category" className="flex flex-wrap gap-2">
              {[{ id: ALL, name: 'All' }, ...menu.data.categories].map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={category === c.id}
                  onClick={() => setCategory(c.id)}
                  className={cn(
                    'rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600',
                    category === c.id
                      ? 'border-brand-600 bg-brand-50 text-brand-800 dark:bg-brand-500/15 dark:text-brand-300'
                      : 'border-line bg-card text-ink hover:border-brand-500',
                  )}
                >
                  {c.name}
                </button>
              ))}
            </div>
          )}

          {menu.isPending ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {Array.from({ length: 8 }, (_, i) => (
                <Skeleton key={i} className="h-24 rounded-xl" />
              ))}
            </div>
          ) : menu.isError ? (
            <EmptyState title="Couldn’t load the menu" description={getErrorMessage(menu.error)} />
          ) : shown.length === 0 ? (
            <EmptyState
              title={dishes.length === 0 ? 'No dishes on the menu' : 'No dish matches'}
              description={
                dishes.length === 0
                  ? 'Add dishes in Menu first. Dishes marked sold out are not offered here.'
                  : 'Try another word or category.'
              }
            />
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {shown.map((d) => {
                const qty = inCart(d.id);
                const many = dishChoices(d).length > 0;
                return (
                  <li key={d.id}>
                    <button
                      type="button"
                      onClick={() => add(d)}
                      className={cn(
                        'relative flex h-full min-h-24 w-full flex-col justify-between rounded-xl border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600',
                        qty > 0
                          ? 'border-brand-600 bg-brand-50 dark:bg-brand-500/15'
                          : 'border-line bg-card hover:border-brand-500',
                      )}
                    >
                      <span className="flex items-start gap-2">
                        <span
                          aria-hidden
                          className={cn(
                            'mt-1 size-2.5 shrink-0 rounded-full',
                            d.isVeg ? 'bg-green-600' : 'bg-red-600',
                          )}
                        />
                        <span className="text-sm font-medium text-ink">{d.name}</span>
                      </span>
                      <span className="mt-2 text-sm tabular-nums text-muted">
                        {many && 'from '}
                        {formatPrice(dishFromPrice(d))}
                      </span>
                      {qty > 0 && (
                        <span className="absolute -right-2 -top-2 grid min-w-6 place-items-center rounded-full bg-brand-700 px-1.5 text-xs font-semibold text-white">
                          {qty}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <aside
          aria-label="Order"
          className="space-y-4 rounded-2xl border border-line bg-card p-5 shadow-card lg:sticky lg:top-24"
        >
          <h2 className="font-heading text-2xl text-ink">Order</h2>

          <div
            role="radiogroup"
            aria-label="Dine in or takeaway"
            className="grid grid-cols-2 gap-2"
          >
            {(
              [
                ['TAKEAWAY', 'Takeaway'],
                ['DINE_IN', 'Dine in'],
              ] as const
            ).map(([v, label]) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={orderType === v}
                onClick={() => {
                  setOrderType(v);
                  if (v === 'TAKEAWAY') setTableId('');
                }}
                className={cn(
                  'h-11 rounded-lg border text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600',
                  orderType === v
                    ? 'border-brand-600 bg-brand-50 text-brand-800 dark:bg-brand-500/15 dark:text-brand-300'
                    : 'border-line bg-card text-ink hover:border-brand-500',
                )}
              >
                {label}
              </button>
            ))}
          </div>
          {orderType === 'DINE_IN' && (
            <Select
              label="Table"
              value={tableId}
              onChange={(e) => setTableId(e.target.value)}
              options={tableOptions}
              hint="Pick a table to add this to its bill"
            />
          )}

          {lines.length === 0 && customs.length === 0 ? (
            <p className="rounded-lg bg-ink/5 px-3 py-6 text-center text-sm text-muted">
              Tap dishes to add them
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {lines.map((l) => (
                <li key={l.key} className="flex items-center gap-2 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink">{l.lineLabel}</p>
                    <p className="text-xs tabular-nums text-muted">
                      {formatPrice(l.priceInPaise * l.quantity)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="outline"
                      size="icon"
                      aria-label={`One less ${l.lineLabel}`}
                      onClick={() => setQty(l.key, l.quantity - 1)}
                    >
                      <Minus />
                    </Button>
                    <span
                      className="w-7 text-center text-sm tabular-nums"
                      aria-label={`${l.quantity} ${l.lineLabel}`}
                    >
                      {l.quantity}
                    </span>
                    <Button
                      variant="outline"
                      size="icon"
                      aria-label={`One more ${l.lineLabel}`}
                      onClick={() => setQty(l.key, l.quantity + 1)}
                    >
                      <Plus />
                    </Button>
                  </div>
                </li>
              ))}
              {customs.map((c, i) => (
                <li key={`${c.name}-${i}`} className="flex items-center gap-2 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink">
                      {c.name}{' '}
                      <span className="text-xs font-normal text-muted">× {c.quantity}</span>
                    </p>
                    <p className="text-xs tabular-nums text-muted">
                      {formatPrice(c.unitPricePaise * c.quantity)}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove ${c.name}`}
                    onClick={() => setCustoms((x) => x.filter((_, j) => j !== i))}
                  >
                    <Trash2 />
                  </Button>
                </li>
              ))}
            </ul>
          )}

          {canAdjust && <CustomItemForm onAdd={(c) => setCustoms((x) => [...x, c].slice(0, 10))} />}

          <details className="group rounded-lg border border-line px-3 py-2">
            <summary className="cursor-pointer text-sm font-medium text-ink">
              Guest details (optional)
            </summary>
            <div className="mt-3 grid gap-3">
              <Input
                label="Name"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                maxLength={60}
                autoComplete="off"
              />
              <Input
                label="Phone"
                value={guestPhone}
                onChange={(e) => setGuestPhone(e.target.value)}
                inputMode="tel"
                autoComplete="off"
              />
            </div>
          </details>

          <Switch
            checked={sendToKitchen}
            onCheckedChange={setSendToKitchen}
            label="Send to the kitchen"
            description={
              sendToKitchen
                ? 'It appears on the kitchen screen.'
                : 'Nothing to cook: it is only billed.'
            }
          />

          <dl className="space-y-1 border-t border-line pt-3 text-sm">
            <div className="flex justify-between text-muted">
              <dt>Subtotal ({plural(count + customs.length, 'item')})</dt>
              <dd className="tabular-nums">
                {formatPrice(totals.subtotalPaise + offered.savingsPaise)}
              </dd>
            </div>
            {offered.savingsPaise > 0 && (
              <div className="flex justify-between text-green-800 dark:text-green-300">
                <dt>Offers on dishes</dt>
                <dd className="tabular-nums">−{formatPrice(offered.savingsPaise)}</dd>
              </div>
            )}
            {billOffer && (
              <div className="flex justify-between text-green-800 dark:text-green-300">
                <dt>Offer · {billOffer.name}</dt>
                <dd className="tabular-nums">−{formatPrice(billOffer.amountPaise)}</dd>
              </div>
            )}
            {totals.taxPaise > 0 && (
              <div className="flex justify-between text-muted">
                <dt>{settings.data?.pricesIncludeTax ? 'Includes GST' : 'GST'}</dt>
                <dd className="tabular-nums">{formatPrice(totals.taxPaise)}</dd>
              </div>
            )}
            <div className="flex items-baseline justify-between pt-1">
              <dt className="font-semibold text-ink">Total</dt>
              <dd className="font-heading text-3xl tabular-nums text-ink">
                {formatPrice(totals.totalPaise)}
              </dd>
            </div>
          </dl>

          <div className="grid gap-2">
            <Button
              size="lg"
              disabled={!ready}
              loading={create.isPending && create.variables === true}
              onClick={() => create.mutate(true)}
            >
              Create bill &amp; print
            </Button>
            <Button
              variant="outline"
              size="lg"
              disabled={!ready}
              loading={create.isPending && create.variables === false}
              onClick={() => create.mutate(false)}
            >
              Create bill
            </Button>
          </div>
        </aside>
      </div>
      <OptionChooser
        dish={choosing}
        options={choosing ? dishChoices(choosing) : []}
        onClose={() => setChoosing(null)}
        onPick={(o) => {
          if (choosing) addKey(cartKey(choosing.id, o.name));
          setChoosing(null);
        }}
      />
    </>
  );
}

/** An item that is not on the menu: "Carry bag", 2 × ₹5 (Owner, Manager). */
function CustomItemForm({ onAdd }: { onAdd: (c: AddBillItemInput) => void }) {
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const amount = Number(price);
  const valid = name.trim().length > 0 && price !== '' && Number.isFinite(amount) && amount >= 0;
  return (
    <form
      className="grid grid-cols-[1fr_6rem_auto] items-end gap-2 border-t border-line pt-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        onAdd({ name: name.trim(), quantity: 1, unitPricePaise: Math.round(amount * 100) });
        setName('');
        setPrice('');
      }}
    >
      <Input
        label="Other item"
        placeholder="Not on the menu"
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={60}
      />
      <Input
        label="Price"
        type="number"
        min={0}
        step="0.01"
        inputMode="decimal"
        leading="₹"
        value={price}
        onChange={(e) => setPrice(e.target.value)}
      />
      <Button type="submit" variant="outline" disabled={!valid} aria-label="Add other item">
        <Plus aria-hidden />
      </Button>
    </form>
  );
}
