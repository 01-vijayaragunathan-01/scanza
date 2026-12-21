import type { DishPricingFields } from './dishes';
import type { OfferRule } from './offers';
import { z } from 'zod';
import type { OrderType } from './enums';
import type { PaperWidth } from './billing';
import { paginationQuerySchema, phoneSchema } from './schemas/common';

/**
 * Bills (SCANZAA.md Prompt 24): the maths, numbering, wording and types shared by the API and the web app.
 * All money is in paise. Scanzaa records how a bill was paid; it never takes payment.
 */

export const BillStatus = { OPEN: 'OPEN', PAID: 'PAID', VOID: 'VOID' } as const;
export type BillStatus = (typeof BillStatus)[keyof typeof BillStatus];

export const PaymentMode = { CASH: 'CASH', UPI: 'UPI', CARD: 'CARD', OTHER: 'OTHER' } as const;
export type PaymentMode = (typeof PaymentMode)[keyof typeof PaymentMode];
export const PAYMENT_MODE_LABEL: Record<PaymentMode, string> = {
  CASH: 'Cash',
  UPI: 'UPI',
  CARD: 'Card',
  OTHER: 'Other',
};

export const DiscountKind = { PERCENT: 'PERCENT', AMOUNT: 'AMOUNT' } as const;
export type DiscountKind = (typeof DiscountKind)[keyof typeof DiscountKind];

// ---------- the maths ----------

/** PERCENT: `value` in basis points (1000 = 10 %). AMOUNT: `value` in paise. */
export type BillDiscount = { kind: DiscountKind; value: number };

export type BillCalculation = {
  subtotalPaise: number;
  /** Whole-bill offer (Prompt 31); 0 when none. */
  offerDiscountPaise: number;
  discountPaise: number;
  /** Value the tax is charged on (inclusive prices: the price minus the tax inside it). */
  taxableValuePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  /** cgst + sgst (always equal halves). */
  taxPaise: number;
  /** Added to reach a whole rupee: negative rounds down. */
  roundOffPaise: number;
  totalPaise: number;
};

/** The discount in paise, never more than the subtotal. */
export function discountPaiseFor(subtotalPaise: number, discount: BillDiscount | null): number {
  if (!discount || subtotalPaise <= 0) return 0;
  const raw =
    discount.kind === 'PERCENT'
      ? Math.round((subtotalPaise * discount.value) / 10_000)
      : discount.value;
  return Math.max(0, Math.min(subtotalPaise, raw));
}

/** GST split into equal CGST and SGST. `rate` is the total GST % (5 → 2.5 % + 2.5 %). */
const halfTax = (basePaise: number, rate: number, inclusive: boolean) =>
  Math.round(inclusive ? (basePaise * rate) / (200 + 2 * rate) : (basePaise * rate) / 200);

/**
 * Totals of a bill. The discount comes off before tax. Prices exclusive of GST: tax is added on top. Prices
 * inclusive: the tax inside the price is shown and the total stays the price. The total is rounded to a whole
 * rupee and the difference shown as the round off. A rate of 0 means no GST lines at all.
 */
export function computeBillTotals(input: {
  subtotalPaise: number;
  /** A whole-bill offer (Prompt 31), taken off before the manual discount. */
  offerDiscountPaise?: number;
  discount: BillDiscount | null;
  taxPercent: number;
  pricesIncludeTax: boolean;
}): BillCalculation {
  const { subtotalPaise, taxPercent: rate, pricesIncludeTax: inclusive } = input;
  const offerDiscountPaise = Math.min(input.offerDiscountPaise ?? 0, subtotalPaise);
  const discountPaise = discountPaiseFor(subtotalPaise - offerDiscountPaise, input.discount);
  const base = subtotalPaise - offerDiscountPaise - discountPaise;
  const half = rate > 0 ? halfTax(base, rate, inclusive) : 0;
  const taxPaise = half * 2;
  const beforeRound = inclusive ? base : base + taxPaise;
  const totalPaise = Math.round(beforeRound / 100) * 100;
  return {
    subtotalPaise,
    offerDiscountPaise,
    discountPaise,
    taxableValuePaise: inclusive ? base - taxPaise : base,
    cgstPaise: half,
    sgstPaise: half,
    taxPaise,
    roundOffPaise: totalPaise - beforeRound,
    totalPaise,
  };
}

/**
 * Tax and total of one order (what guests see in the cart). Exclusive prices keep the original rule
 * (`taxFor`); inclusive prices use the same split as the bill so the numbers agree.
 */
export function orderTotals(
  subtotalPaise: number,
  taxPercent: number,
  pricesIncludeTax: boolean,
): { taxPaise: number; totalPaise: number } {
  if (taxPercent <= 0) return { taxPaise: 0, totalPaise: subtotalPaise };
  if (pricesIncludeTax) {
    return {
      taxPaise: halfTax(subtotalPaise, taxPercent, true) * 2,
      totalPaise: subtotalPaise,
    };
  }
  const taxPaise = Math.round((subtotalPaise * taxPercent) / 100);
  return { taxPaise, totalPaise: subtotalPaise + taxPaise };
}

// ---------- finding what is waiting ----------

/**
 * Finds waiting orders by what a guest says at the counter: "14" (kiosk or counter number, or table T14),
 * "kiosk 14", "T4". Digits alone match the number exactly ("1" does not bring up #14); if nothing has that exact
 * number it falls back to "contains", so a half-typed number still shows something. Empty text keeps everything.
 */
export function filterByPlaceLabel<T extends { placeLabel: string }>(
  items: T[],
  text: string,
): T[] {
  const squash = (v: string) => v.toLowerCase().replace(/[\s#.·-]+/g, '');
  const q = squash(text);
  if (!q) return items;
  if (/^\d+$/.test(q)) {
    const exact = items.filter((w) => /(\d+)$/.exec(squash(w.placeLabel))?.[1] === q);
    if (exact.length > 0) return exact;
  }
  return items.filter((w) => squash(w.placeLabel).includes(q));
}

// ---------- numbering ----------

/** Indian financial year of a moment ("2026-27": April to March, by the IST calendar). */
export function financialYearOf(date: Date): string {
  const ist = new Date(date.getTime() + 5.5 * 3_600_000);
  const month = ist.getUTCMonth(); // 0 = January
  const start = month >= 3 ? ist.getUTCFullYear() : ist.getUTCFullYear() - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

/** "DB/2026-27/00127", or "2026-27/00127" without a prefix. */
export function formatBillNumber(prefix: string | null, financialYear: string, billNumber: number) {
  const n = String(billNumber).padStart(5, '0');
  return prefix ? `${prefix}/${financialYear}/${n}` : `${financialYear}/${n}`;
}

// ---------- words ----------

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function below100(n: number): string {
  if (n < 20) return ONES[n]!;
  return TENS[Math.floor(n / 10)]! + (n % 10 ? `-${ONES[n % 10]}` : '');
}
function below1000(n: number): string {
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  return [hundreds ? `${ONES[hundreds]} Hundred` : '', rest ? below100(rest) : '']
    .filter(Boolean)
    .join(' ');
}

/** "Rupees Five Hundred Forty-Eight Only", with Indian grouping (lakh, crore) and paise when there are any. */
export function amountInWords(paise: number): string {
  const abs = Math.abs(Math.round(paise));
  const rupees = Math.floor(abs / 100);
  const ps = abs % 100;
  const parts = [
    [Math.floor(rupees / 10_000_000), 'Crore'],
    [Math.floor((rupees % 10_000_000) / 100_000), 'Lakh'],
    [Math.floor((rupees % 100_000) / 1000), 'Thousand'],
  ] as const;
  const words = [
    ...parts.filter(([n]) => n > 0).map(([n, unit]) => `${below1000(n)} ${unit}`),
    rupees % 1000 ? below1000(rupees % 1000) : '',
  ]
    .filter(Boolean)
    .join(' ');
  return `${paise < 0 ? 'Minus ' : ''}Rupees ${words || 'Zero'}${
    ps ? ` and ${below100(ps)} Paise` : ''
  } Only`;
}

// ---------- API input ----------

const id = z.string().trim().min(1).max(64);
const MAX_QUICK_QUANTITY = 50;

export const billParamSchema = z.object({ rid: id, id });
export const billItemParamSchema = z.object({ rid: id, id, itemId: id });
export const billsRestaurantParamSchema = z.object({ rid: id });

/** POST /restaurants/:rid/bills — a table's open session, or one order without a table. */
export const createBillSchema = z
  .object({ sessionId: id.optional(), orderId: id.optional() })
  .refine((v) => (v.sessionId ? 1 : 0) + (v.orderId ? 1 : 0) === 1, {
    message: 'Give a sessionId (a table) or an orderId (an order without a table)',
  });
export type CreateBillInput = z.infer<typeof createBillSchema>;

/** A custom line added at the counter (Owner, Manager): "Water bottle", 1 × ₹20. */
export const addBillItemSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(60),
  quantity: z.number().int().min(1).max(99).default(1),
  unitPricePaise: z.number().int().min(0).max(10_000_000),
});
export type AddBillItemInput = z.infer<typeof addBillItemSchema>;

/** Bill discount: a percentage (0.01–100, two decimals at most) or an amount in paise, with a reason. */
export const setDiscountSchema = z
  .object({
    percent: z.number().min(0.01).max(100).multipleOf(0.01).optional(),
    amountPaise: z.number().int().min(1).max(100_000_000).optional(),
    reason: z.string().trim().min(2, 'Give a reason').max(120),
  })
  .refine((v) => (v.percent !== undefined ? 1 : 0) + (v.amountPaise !== undefined ? 1 : 0) === 1, {
    message: 'Give either a percentage or an amount',
  });
export type SetDiscountInput = z.infer<typeof setDiscountSchema>;

const quickLineSchema = z.object({
  dishId: id,
  quantity: z.number().int().min(1).max(MAX_QUICK_QUANTITY),
  option: z.string().trim().min(1).max(30).optional(),
});

/**
 * POST /restaurants/:rid/bills/quick (Prompt 25): a walk-in or phone order taken at the counter. Becomes a COUNTER
 * order plus its bill. A table (dine in only) puts it on that table's bill; without one it is a bill of its own.
 * Custom items (not on the menu) need the right to adjust bills (Owner, Manager).
 */
export const quickBillSchema = z
  .object({
    items: z.array(quickLineSchema).min(1, 'Add at least one dish').max(40),
    customItems: z.array(addBillItemSchema).max(10).optional(),
    orderType: z.enum(['DINE_IN', 'TAKEAWAY']),
    tableId: id.optional(),
    /** Also show the order on the kitchen screen (default). Off = nothing to cook, only to bill. */
    sendToKitchen: z.boolean().default(true),
    customerName: z.string().trim().min(1).max(60).optional(),
    customerPhone: phoneSchema.optional(),
    note: z.string().trim().max(300).optional(),
  })
  .refine((v) => !(v.tableId && v.orderType === 'TAKEAWAY'), {
    message: 'A takeaway order has no table',
    path: ['tableId'],
  });
export type QuickBillInput = z.infer<typeof quickBillSchema>;

export const payBillSchema = z.object({ paymentMode: z.enum(PaymentMode) });
export type PayBillInput = z.infer<typeof payBillSchema>;

export const voidBillSchema = z.object({
  reason: z.string().trim().min(3, 'Give a reason').max(200),
});
export type VoidBillInput = z.infer<typeof voidBillSchema>;

const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
export const listBillsQuerySchema = paginationQuerySchema.extend({
  /** IST calendar day the bill was made. */
  date: ymd.optional(),
  status: z.enum(BillStatus).optional(),
  /** A bill number ("127", "DB/2026-27/00127") or a table / order label. */
  search: z.string().trim().max(60).optional(),
});
export type ListBillsQuery = z.infer<typeof listBillsQuerySchema>;

// ---------- DTOs ----------

/** What a bill prints at the top; a snapshot, refreshed while the bill is OPEN. */
export type BillHeaderDto = {
  name: string;
  address: string | null;
  phone: string | null;
  /** Only when the restaurant charges GST. */
  gstin: string | null;
  fssaiNumber: string | null;
  logoUrl: string | null;
  footer: string | null;
};

export type BillLineDto = {
  id: string;
  name: string;
  quantity: number;
  unitPricePaise: number;
  amountPaise: number;
  isCustom: boolean;
};

export type BillDto = {
  id: string;
  restaurantId: string;
  status: BillStatus;
  /** "DB/2026-27/00127" */
  number: string;
  financialYear: string;
  billNumber: number;
  placeLabel: string;
  orderType: OrderType;
  waiterName: string | null;
  isTable: boolean;
  lines: BillLineDto[];
  taxPercent: number;
  pricesIncludeTax: boolean;
  subtotalPaise: number;
  /** A whole-bill offer the bill got (Prompt 31). */
  offer: { name: string; paise: number } | null;
  discount: { kind: DiscountKind; value: number; paise: number; reason: string | null } | null;
  taxableValuePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  taxPaise: number;
  roundOffPaise: number;
  totalPaise: number;
  totalInWords: string;
  paymentMode: PaymentMode | null;
  paidAt: string | null;
  paidBy: { id: string; name: string } | null;
  printedCount: number;
  voidReason: string | null;
  voidedAt: string | null;
  voidedBy: { id: string; name: string } | null;
  header: BillHeaderDto;
  paperWidth: PaperWidth;
  /** Orders of this bill still being prepared (a table's bill can't be paid until they are served or cancelled). */
  ordersInProgress: number;
  createdAt: string;
};

export type BillListItemDto = {
  id: string;
  number: string;
  status: BillStatus;
  placeLabel: string;
  orderType: OrderType;
  totalPaise: number;
  paymentMode: PaymentMode | null;
  createdAt: string;
  paidAt: string | null;
};

export type BillListSummaryDto = { paidCount: number; paidPaise: number; openCount: number };

/** Something waiting to be billed: a table with orders, an order without a table, or a bill not paid yet. */
export type WaitingBillItemDto = {
  key: string;
  kind: 'TABLE' | 'ORDER';
  sessionId: string | null;
  orderId: string | null;
  placeLabel: string;
  orderType: OrderType;
  orderCount: number;
  itemCount: number;
  /** Order totals added up (the bill's own total can differ: discounts, custom items, rounding). */
  estimatedTotalPaise: number;
  inProgressCount: number;
  openedAt: string;
  bill: { id: string; number: string } | null;
};

export type BillUpdatedEventDto = {
  restaurantId: string;
  billId: string;
  status: BillStatus;
};

/** The menu as the counter sees it: available dishes only, by category. */
export type BillMenuDto = {
  /** Offers that may apply (the screen checks the time); prices are always set by the server. */
  offers: OfferRule[];
  categories: {
    id: string;
    name: string;
    dishes: ({ id: string; name: string; isVeg: boolean } & DishPricingFields)[];
  }[];
};

// ---------- day-end report (Prompt 25) ----------

export const dayReportQuerySchema = z.object({ date: ymd.optional() });
export type DayReportQuery = z.infer<typeof dayReportQuerySchema>;

export type ReportSplit = { count: number; totalPaise: number };

/** Where a bill came from: a table's bill (QR and waiter orders), the kiosk, or the counter. */
export type ReportSource = 'TABLE' | 'KIOSK' | 'COUNTER';

/**
 * Closing report of one IST day. Sales = bills marked paid that day (by payment time) and not voided since;
 * voids by the time they were voided; open = bills made that day that are still unpaid.
 */
export type DayReportDto = {
  date: string;
  generatedAt: string;
  header: Pick<BillHeaderDto, 'name' | 'address' | 'phone' | 'gstin' | 'fssaiNumber'>;
  sales: {
    billCount: number;
    subtotalPaise: number;
    discountPaise: number;
    taxableValuePaise: number;
    cgstPaise: number;
    sgstPaise: number;
    roundOffPaise: number;
    totalPaise: number;
  };
  byPayment: (ReportSplit & { mode: PaymentMode })[];
  bySource: (ReportSplit & { source: ReportSource })[];
  byType: (ReportSplit & { orderType: OrderType })[];
  /** GST by rate (each bill keeps the rate it was made with). */
  byTaxRate: {
    taxPercent: number;
    taxableValuePaise: number;
    cgstPaise: number;
    sgstPaise: number;
  }[];
  voided: {
    count: number;
    totalPaise: number;
    bills: {
      number: string;
      placeLabel: string;
      totalPaise: number;
      reason: string | null;
      by: string | null;
      wasPaid: boolean;
    }[];
  };
  open: ReportSplit;
  /** Dishes and custom items sold on the paid bills, best sellers first (top 25). */
  items: { name: string; quantity: number; amountPaise: number }[];
};
