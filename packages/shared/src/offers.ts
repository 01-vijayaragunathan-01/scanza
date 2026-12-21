import { z } from 'zod';

/**
 * Offers (SCANZAA.md Prompt 31), all configurable by the restaurant:
 * - PRICE_CUT: dishes or categories cost less (a % or an amount), e.g. Biryani ₹249 → ₹199.
 * - BUY_X_GET_Y: buy X, get Y free, e.g. buy 2 parotta get 1 free (the cheapest ones are free).
 * - ORDER_DISCOUNT: a % or an amount off the bill above a minimum, e.g. 10% off above ₹500.
 * Each can run between two dates, on some weekdays and between two times (happy hour), and can be paused.
 * Combos are dishes (Dish.comboItems): several items at one price.
 *
 * The API prices every order and bill with these functions; screens use them to show the same numbers.
 */

export const OfferKind = {
  PRICE_CUT: 'PRICE_CUT',
  BUY_X_GET_Y: 'BUY_X_GET_Y',
  ORDER_DISCOUNT: 'ORDER_DISCOUNT',
} as const;
export type OfferKind = (typeof OfferKind)[keyof typeof OfferKind];
export const OFFER_KIND_LABEL: Record<OfferKind, string> = {
  PRICE_CUT: 'Price cut',
  BUY_X_GET_Y: 'Buy X get Y free',
  ORDER_DISCOUNT: 'Discount on the bill',
};
export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export const MAX_OFFERS = 50;

export type OfferRule = {
  id: string;
  name: string;
  kind: OfferKind;
  /** Whole percent (1–100) or an amount in paise: one of the two (not for BUY_X_GET_Y). */
  percent: number | null;
  amountPaise: number | null;
  /** PRICE_CUT / BUY_X_GET_Y: the dishes and / or categories it covers. */
  dishIds: string[];
  categoryIds: string[];
  buyQty: number | null;
  getQty: number | null;
  /** ORDER_DISCOUNT */
  minOrderPaise: number | null;
  maxDiscountPaise: number | null;
  /** When: YYYY-MM-DD (IST, inclusive), weekdays (0 = Sunday; empty = every day), HH:MM–HH:MM (IST). */
  startsOn: string | null;
  endsOn: string | null;
  days: number[];
  startTime: string | null;
  endTime: string | null;
};
export type OfferDto = OfferRule & { isActive: boolean; createdAt: string; updatedAt: string };

// ---------- input ----------

const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM');
const ids = z.array(z.string().trim().min(1).max(64)).max(200);
const offerFields = {
  name: z.string().trim().min(2, 'At least 2 characters').max(60),
  kind: z.enum(OfferKind),
  isActive: z.boolean(),
  percent: z.number().int().min(1).max(100).nullable(),
  amountPaise: z.number().int().min(1).max(10_000_000).nullable(),
  dishIds: ids,
  categoryIds: ids,
  buyQty: z.number().int().min(1).max(20).nullable(),
  getQty: z.number().int().min(1).max(20).nullable(),
  minOrderPaise: z.number().int().min(0).max(100_000_000).nullable(),
  maxDiscountPaise: z.number().int().min(1).max(100_000_000).nullable(),
  startsOn: ymd.nullable(),
  endsOn: ymd.nullable(),
  days: z.array(z.number().int().min(0).max(6)).max(7),
  startTime: hhmm.nullable(),
  endTime: hhmm.nullable(),
};

/** Fields that only make sense together, by kind. */
export function offerProblem(o: Partial<OfferRule>): { path: string; message: string } | null {
  const targets = (o.dishIds?.length ?? 0) + (o.categoryIds?.length ?? 0);
  if (o.kind === 'PRICE_CUT' || o.kind === 'ORDER_DISCOUNT') {
    if ((o.percent == null) === (o.amountPaise == null)) {
      return { path: 'percent', message: 'Give either a percent or an amount' };
    }
  }
  if ((o.kind === 'PRICE_CUT' || o.kind === 'BUY_X_GET_Y') && targets === 0) {
    return { path: 'dishIds', message: 'Pick the dishes or categories it is for' };
  }
  if (o.kind === 'BUY_X_GET_Y' && (o.buyQty == null || o.getQty == null)) {
    return { path: 'buyQty', message: 'Say how many to buy and how many are free' };
  }
  if (o.startsOn && o.endsOn && o.startsOn > o.endsOn) {
    return { path: 'endsOn', message: 'The end date is before the start date' };
  }
  if ((o.startTime == null) !== (o.endTime == null)) {
    return { path: 'endTime', message: 'Give both times, or neither' };
  }
  if (o.startTime && o.startTime === o.endTime) {
    return { path: 'endTime', message: 'Start and end time are the same' };
  }
  return null;
}
const refine = (v: Partial<OfferRule>, ctx: z.RefinementCtx) => {
  const p = offerProblem(v);
  if (p) ctx.addIssue({ code: 'custom', path: [p.path], message: p.message });
};

export const createOfferSchema = z
  .object({
    name: offerFields.name,
    kind: offerFields.kind,
    isActive: offerFields.isActive.default(true),
    percent: offerFields.percent.default(null),
    amountPaise: offerFields.amountPaise.default(null),
    dishIds: offerFields.dishIds.default([]),
    categoryIds: offerFields.categoryIds.default([]),
    buyQty: offerFields.buyQty.default(null),
    getQty: offerFields.getQty.default(null),
    minOrderPaise: offerFields.minOrderPaise.default(null),
    maxDiscountPaise: offerFields.maxDiscountPaise.default(null),
    startsOn: offerFields.startsOn.default(null),
    endsOn: offerFields.endsOn.default(null),
    days: offerFields.days.default([]),
    startTime: offerFields.startTime.default(null),
    endTime: offerFields.endTime.default(null),
  })
  .superRefine(refine);
export type CreateOfferInput = z.infer<typeof createOfferSchema>;
/** Partial; the service checks the saved offer with the changes applied. */
export const updateOfferSchema = z
  .object(offerFields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });
export type UpdateOfferInput = z.infer<typeof updateOfferSchema>;
export const offerParamSchema = z.object({
  rid: z.string().trim().min(1).max(64),
  id: z.string().trim().min(1).max(64),
});

// ---------- when ----------

const IST_MS = 5.5 * 3_600_000;
/** The IST calendar day, weekday and HH:MM of a moment. */
export function istClock(at: Date) {
  const ist = new Date(at.getTime() + IST_MS);
  const iso = ist.toISOString();
  return { ymd: iso.slice(0, 10), day: ist.getUTCDay(), hm: iso.slice(11, 16) };
}

/** Running at this moment (a time window may cross midnight, e.g. 22:00–02:00). */
export function isOfferLive(o: OfferRule & { isActive?: boolean }, at: Date): boolean {
  if (o.isActive === false) return false;
  const { ymd: today, day, hm } = istClock(at);
  if (o.startsOn && today < o.startsOn) return false;
  if (o.endsOn && today > o.endsOn) return false;
  if (o.days.length > 0 && !o.days.includes(day)) return false;
  if (o.startTime && o.endTime) {
    const inside =
      o.startTime < o.endTime
        ? hm >= o.startTime && hm < o.endTime
        : hm >= o.startTime || hm < o.endTime;
    if (!inside) return false;
  }
  return true;
}

const covers = (o: OfferRule, dishId: string, categoryId: string) =>
  o.dishIds.includes(dishId) || o.categoryIds.includes(categoryId);
const cutOf = (o: OfferRule, unitPaise: number) =>
  o.percent != null
    ? Math.round((unitPaise * o.percent) / 100)
    : Math.min(o.amountPaise ?? 0, unitPaise);

// ---------- lines ----------

export type OfferLineIn = {
  dishId: string;
  categoryId: string;
  quantity: number;
  /** Price before offers (the dish or its chosen option). */
  unitPaise: number;
  /** Shown name ("Chicken Tikka (Half)"). */
  name: string;
};
export type OfferLineOut<T extends OfferLineIn = OfferLineIn> = Omit<T, 'unitPaise'> & {
  /** What is charged per unit. */
  pricePaise: number;
  /** Price before offers. */
  listPricePaise: number;
  /** The offer that changed this line, if any. */
  offerName: string | null;
  free: boolean;
};

/**
 * Applies the live price cuts (the best one per line) and then the "buy X get Y free" offers (the cheapest units
 * are free; free units become their own line). Lines keep their order; a split line's free part follows it.
 */
export function applyLineOffers<T extends OfferLineIn>(
  lines: T[],
  offers: (OfferRule & { isActive?: boolean })[],
  at: Date,
): { lines: OfferLineOut<T>[]; savingsPaise: number } {
  const live = offers.filter((o) => isOfferLive(o, at));
  let out: (OfferLineOut<T> & { group: number })[] = lines.map((l, i) => {
    let best: { cut: number; name: string } | null = null;
    for (const o of live) {
      if (o.kind !== 'PRICE_CUT' || !covers(o, l.dishId, l.categoryId)) continue;
      const cut = cutOf(o, l.unitPaise);
      if (cut > 0 && (!best || cut > best.cut)) best = { cut, name: o.name };
    }
    const { unitPaise: _u, ...rest } = l;
    return {
      ...rest,
      listPricePaise: l.unitPaise,
      pricePaise: l.unitPaise - (best?.cut ?? 0),
      offerName: best?.name ?? null,
      free: false,
      group: i,
    };
  });

  const used = new Set<number>(); // lines already in a buy-X-get-Y deal
  for (const o of live) {
    if (o.kind !== 'BUY_X_GET_Y' || !o.buyQty || !o.getQty) continue;
    const match = out.filter(
      (l) => !l.free && !used.has(l.group) && covers(o, l.dishId, l.categoryId),
    );
    const units = match.reduce((n, l) => n + l.quantity, 0);
    let free = Math.floor(units / (o.buyQty + o.getQty)) * o.getQty;
    match.forEach((l) => used.add(l.group));
    if (free === 0) continue;
    const next: typeof out = [];
    // The cheapest units go free first.
    const order = [...match].sort((a, b) => a.pricePaise - b.pricePaise);
    const freeBy = new Map<number, number>();
    for (const l of order) {
      const take = Math.min(l.quantity, free);
      if (take > 0) freeBy.set(l.group, take);
      free -= take;
    }
    for (const l of out) {
      const f = l.free ? 0 : (freeBy.get(l.group) ?? 0);
      if (f === 0) {
        next.push(l);
        continue;
      }
      if (l.quantity > f) next.push({ ...l, quantity: l.quantity - f });
      next.push({ ...l, quantity: f, pricePaise: 0, offerName: o.name, free: true });
    }
    out = next;
  }
  const savingsPaise = out.reduce((n, l) => n + (l.listPricePaise - l.pricePaise) * l.quantity, 0);
  return {
    lines: out.map(({ group: _g, ...l }) => l as unknown as OfferLineOut<T>),
    savingsPaise,
  };
}

/** The best live whole-bill discount for this subtotal, if any. */
export function orderDiscountFor(
  subtotalPaise: number,
  offers: (OfferRule & { isActive?: boolean })[],
  at: Date,
): { name: string; amountPaise: number } | null {
  let best: { name: string; amountPaise: number } | null = null;
  for (const o of offers) {
    if (o.kind !== 'ORDER_DISCOUNT' || !isOfferLive(o, at)) continue;
    if (subtotalPaise < (o.minOrderPaise ?? 0)) continue;
    let amount =
      o.percent != null ? Math.round((subtotalPaise * o.percent) / 100) : (o.amountPaise ?? 0);
    if (o.maxDiscountPaise != null) amount = Math.min(amount, o.maxDiscountPaise);
    amount = Math.min(amount, subtotalPaise);
    if (amount > 0 && (!best || amount > best.amountPaise))
      best = { name: o.name, amountPaise: amount };
  }
  return best;
}

const rupees = (paise: number) =>
  `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

/** "20% off", "₹50 off", "Buy 2 get 1 free", "10% off above ₹500". */
export function offerLabel(o: OfferRule): string {
  const off = o.percent != null ? `${o.percent}% off` : `${rupees(o.amountPaise ?? 0)} off`;
  if (o.kind === 'BUY_X_GET_Y') return `Buy ${o.buyQty} get ${o.getQty} free`;
  if (o.kind === 'ORDER_DISCOUNT') {
    const min = o.minOrderPaise ? ` above ${rupees(o.minOrderPaise)}` : '';
    const max = o.maxDiscountPaise ? ` (up to ${rupees(o.maxDiscountPaise)})` : '';
    return `${off} on the bill${min}${max}`;
  }
  return off;
}

/** For a dish card: the price after the best live cut and the deal tags (empty when no offer). */
export function dishOffer(
  dish: { id: string; categoryId: string; pricePaise: number },
  offers: (OfferRule & { isActive?: boolean })[],
  at: Date,
): { pricePaise: number; labels: string[] } {
  const [line] = applyLineOffers(
    [
      {
        dishId: dish.id,
        categoryId: dish.categoryId,
        quantity: 1,
        unitPaise: dish.pricePaise,
        name: '',
      },
    ],
    offers,
    at,
  ).lines;
  const labels = offers
    .filter(
      (o) => isOfferLive(o, at) && o.kind === 'BUY_X_GET_Y' && covers(o, dish.id, dish.categoryId),
    )
    .map(offerLabel);
  return { pricePaise: line?.pricePaise ?? dish.pricePaise, labels };
}
