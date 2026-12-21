'use client';

import { useEffect, useState } from 'react';
import {
  OFFER_KIND_LABEL,
  OfferKind,
  offerLabel,
  offerProblem,
  WEEKDAYS,
  type DishDto,
  type MenuCategoryDto,
  type OfferDto,
  type OfferRule,
} from '@scanzaa/shared';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { apiPatch, apiPost, getErrorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { toast } from '@/lib/toast';

type Draft = {
  name: string;
  kind: OfferKind;
  by: 'percent' | 'amount';
  value: string;
  dishIds: string[];
  categoryIds: string[];
  buyQty: string;
  getQty: string;
  minOrder: string;
  maxDiscount: string;
  startsOn: string;
  endsOn: string;
  days: number[];
  startTime: string;
  endTime: string;
};
const rupees = (p: number | null) => (p == null ? '' : String(p / 100));
const paise = (v: string) => (v.trim() === '' ? null : Math.round(Number(v) * 100));
const num = (v: string) => (v.trim() === '' ? null : Number(v));

const draftOf = (o: OfferDto | null): Draft => ({
  name: o?.name ?? '',
  kind: o?.kind ?? 'PRICE_CUT',
  by: o?.amountPaise != null ? 'amount' : 'percent',
  value: o?.percent != null ? String(o.percent) : rupees(o?.amountPaise ?? null),
  dishIds: o?.dishIds ?? [],
  categoryIds: o?.categoryIds ?? [],
  buyQty: o?.buyQty != null ? String(o.buyQty) : '2',
  getQty: o?.getQty != null ? String(o.getQty) : '1',
  minOrder: rupees(o?.minOrderPaise ?? null),
  maxDiscount: rupees(o?.maxDiscountPaise ?? null),
  startsOn: o?.startsOn ?? '',
  endsOn: o?.endsOn ?? '',
  days: o?.days ?? [],
  startTime: o?.startTime ?? '',
  endTime: o?.endTime ?? '',
});

/** The rule the API gets (only the fields of the chosen kind). */
function ruleOf(d: Draft): Omit<OfferRule, 'id'> {
  const money = d.kind !== 'BUY_X_GET_Y';
  return {
    name: d.name.trim(),
    kind: d.kind,
    percent: money && d.by === 'percent' ? num(d.value) : null,
    amountPaise: money && d.by === 'amount' ? paise(d.value) : null,
    dishIds: d.kind === 'ORDER_DISCOUNT' ? [] : d.dishIds,
    categoryIds: d.kind === 'ORDER_DISCOUNT' ? [] : d.categoryIds,
    buyQty: d.kind === 'BUY_X_GET_Y' ? num(d.buyQty) : null,
    getQty: d.kind === 'BUY_X_GET_Y' ? num(d.getQty) : null,
    minOrderPaise: d.kind === 'ORDER_DISCOUNT' ? paise(d.minOrder) : null,
    maxDiscountPaise: d.kind === 'ORDER_DISCOUNT' ? paise(d.maxDiscount) : null,
    startsOn: d.startsOn || null,
    endsOn: d.endsOn || null,
    days: d.days,
    startTime: d.startTime || null,
    endTime: d.endTime || null,
  };
}

/** Create or edit an offer (null = new). */
export function OfferForm({
  open,
  offer,
  restaurantId,
  categories,
  dishes,
  onClose,
  onSaved,
}: {
  open: boolean;
  offer: OfferDto | null;
  restaurantId: string;
  categories: MenuCategoryDto[];
  dishes: DishDto[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [d, setD] = useState<Draft>(() => draftOf(offer));
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [search, setSearch] = useState('');
  useEffect(() => {
    if (open) {
      setD(draftOf(offer));
      setTried(false);
      setSearch('');
    }
  }, [open, offer]);
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));
  const rule = ruleOf(d);
  const problem =
    d.name.trim().length < 2
      ? { path: 'name', message: 'Name it (at least 2 characters)' }
      : d.kind !== 'BUY_X_GET_Y' && (!d.value.trim() || Number(d.value) <= 0)
        ? { path: 'value', message: 'Enter how much off' }
        : d.kind !== 'BUY_X_GET_Y' && d.by === 'percent' && Number(d.value) > 100
          ? { path: 'value', message: 'At most 100%' }
          : offerProblem({ ...rule, id: '' });
  const err = (path: string) => (tried && problem?.path === path ? problem.message : undefined);

  const save = async () => {
    setTried(true);
    if (problem) return;
    setBusy(true);
    try {
      if (offer) await apiPatch(`/restaurants/${restaurantId}/offers/${offer.id}`, rule);
      else await apiPost(`/restaurants/${restaurantId}/offers`, rule);
      toast.success(offer ? 'Offer saved' : 'Offer created');
      onSaved();
    } catch (e) {
      toast.error(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const toggleId = (key: 'dishIds' | 'categoryIds', id: string) =>
    set({ [key]: d[key].includes(id) ? d[key].filter((x) => x !== id) : [...d[key], id] });
  const q = search.trim().toLowerCase();
  const shownDishes = dishes.filter((x) => !q || x.name.toLowerCase().includes(q));

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={offer ? `Edit ${offer.name}` : 'New offer'}
      size="lg"
      closeOnBackdrop={false}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button loading={busy} onClick={() => void save()}>
            {offer ? 'Save offer' : 'Create offer'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <Input
          label="Name guests see"
          placeholder="Biryani Wednesday"
          maxLength={60}
          value={d.name}
          error={err('name')}
          onChange={(e) => set({ name: e.target.value })}
        />
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink">Kind</legend>
          <div role="radiogroup" className="grid gap-2 sm:grid-cols-3">
            {Object.values(OfferKind).map((k) => (
              <Pill key={k} radio on={d.kind === k} onClick={() => set({ kind: k })}>
                {OFFER_KIND_LABEL[k]}
              </Pill>
            ))}
          </div>
        </fieldset>

        {d.kind === 'BUY_X_GET_Y' ? (
          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Buy"
              inputMode="numeric"
              value={d.buyQty}
              error={err('buyQty')}
              onChange={(e) => set({ buyQty: e.target.value.replace(/\D/g, '') })}
            />
            <Input
              label="Get free"
              inputMode="numeric"
              value={d.getQty}
              onChange={(e) => set({ getQty: e.target.value.replace(/\D/g, '') })}
            />
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
            <div role="radiogroup" aria-label="How much off" className="flex gap-2 self-end">
              <Pill radio on={d.by === 'percent'} onClick={() => set({ by: 'percent' })}>
                % off
              </Pill>
              <Pill radio on={d.by === 'amount'} onClick={() => set({ by: 'amount' })}>
                ₹ off
              </Pill>
            </div>
            <Input
              label={d.by === 'percent' ? 'Percent off' : 'Amount off'}
              inputMode="decimal"
              leading={d.by === 'amount' ? '₹' : undefined}
              trailing={d.by === 'percent' ? '%' : undefined}
              value={d.value}
              error={err('value') ?? err('percent')}
              onChange={(e) => set({ value: e.target.value })}
            />
          </div>
        )}

        {d.kind === 'ORDER_DISCOUNT' ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="When the bill is at least"
              hint="Optional"
              inputMode="decimal"
              leading="₹"
              value={d.minOrder}
              onChange={(e) => set({ minOrder: e.target.value })}
            />
            {d.by === 'percent' && (
              <Input
                label="Most off per bill"
                hint="Optional"
                inputMode="decimal"
                leading="₹"
                value={d.maxDiscount}
                onChange={(e) => set({ maxDiscount: e.target.value })}
              />
            )}
          </div>
        ) : (
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-ink">
              On which categories or dishes
            </legend>
            {err('dishIds') && <p className="mb-2 text-sm text-danger">{err('dishIds')}</p>}
            <div className="flex flex-wrap gap-2">
              {categories.map((c) => (
                <Pill
                  key={c.id}
                  on={d.categoryIds.includes(c.id)}
                  onClick={() => toggleId('categoryIds', c.id)}
                >
                  {c.name} (all)
                </Pill>
              ))}
            </div>
            <Input
              className="mt-3"
              aria-label="Find a dish"
              placeholder="Find a dish…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <div className="mt-2 flex max-h-44 flex-wrap gap-2 overflow-y-auto">
              {shownDishes.map((x) => (
                <Pill
                  key={x.id}
                  on={d.dishIds.includes(x.id)}
                  onClick={() => toggleId('dishIds', x.id)}
                >
                  {x.name}
                </Pill>
              ))}
            </div>
          </fieldset>
        )}

        <fieldset className="flex flex-col gap-3 rounded-xl border border-line p-4">
          <legend className="px-1 text-sm font-medium text-ink">When (optional)</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="From"
              type="date"
              value={d.startsOn}
              onChange={(e) => set({ startsOn: e.target.value })}
            />
            <Input
              label="Until"
              type="date"
              min={d.startsOn || undefined}
              value={d.endsOn}
              error={err('endsOn')}
              onChange={(e) => set({ endsOn: e.target.value })}
            />
          </div>
          <div role="group" aria-label="Days" className="flex flex-wrap gap-2">
            {WEEKDAYS.map((w, i) => (
              <Pill
                key={w}
                on={d.days.includes(i)}
                onClick={() =>
                  set({ days: d.days.includes(i) ? d.days.filter((x) => x !== i) : [...d.days, i] })
                }
              >
                {w}
              </Pill>
            ))}
            <span className="self-center text-xs text-muted">None picked = every day</span>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="From time"
              type="time"
              value={d.startTime}
              onChange={(e) => set({ startTime: e.target.value })}
            />
            <Input
              label="To time"
              type="time"
              hint="e.g. 15:00 – 18:00 for a happy hour"
              value={d.endTime}
              error={err('endTime')}
              onChange={(e) => set({ endTime: e.target.value })}
            />
          </div>
        </fieldset>
        {!problem && (
          <p className="rounded-lg bg-brand-50 px-3 py-2 text-sm text-brand-900 dark:bg-brand-500/15 dark:text-brand-200">
            Guests will see: <strong>{offerLabel({ ...rule, id: '' })}</strong>
          </p>
        )}
      </div>
    </Modal>
  );
}

/** A toggle chip: a radio in a one-of group (kind, % / ₹), a checkbox in a pick-many group (dishes, days). */
function Pill({
  on,
  onClick,
  children,
  radio = false,
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
  radio?: boolean;
}) {
  return (
    <button
      type="button"
      role={radio ? 'radio' : 'checkbox'}
      aria-checked={on}
      onClick={onClick}
      className={cn(
        'rounded-full border px-3 py-1.5 text-sm transition-colors',
        on
          ? 'border-brand-600 bg-brand-50 font-medium text-brand-900 dark:bg-brand-500/15 dark:text-brand-200'
          : 'border-line bg-background text-ink hover:border-brand-300',
      )}
    >
      {children}
    </button>
  );
}
