import {
  orderDiscountFor,
  isInSeason,
  ACTIVE_ORDER_STATUSES,
  canAny,
  Permission,
  amountInWords,
  computeBillTotals,
  financialYearOf,
  formatBillNumber,
  ORDER_SOURCE_LABEL,
  type BillDto,
  type BillMenuDto,
  type BillHeaderDto,
  type BillListItemDto,
  type BillListSummaryDto,
  type BillStatus as BillStatusDto,
  type WaitingBillItemDto,
} from '@scanzaa/shared';
import type { Prisma, OrderStatus } from '@prisma/client';
import type { Request } from 'express';
import { logActivity } from '../../lib/activity';
import { prisma } from '../../lib/prisma';
import { emitBillUpdated } from '../../sockets/events';
import { AppError } from '../../utils/AppError';
import { pageArgs, pageMeta } from '../../utils/pagination';
import { istDateString } from '../../utils/time';
import { runningOffers } from '../offers/offers.service';
import { emitOrdersUpdated, placeCounterOrder } from '../orders/orders.service';
import type {
  AddBillItemInput,
  CreateBillInput,
  ListBillsQuery,
  PayBillInput,
  QuickBillInput,
  SetDiscountInput,
  VoidBillInput,
} from './bills.schema';

/**
 * Billing core (SCANZAA.md Prompt 24). A bill covers one table session (all its non-cancelled orders) or one order
 * without a table. Scanzaa records how it was paid and never takes payment. While a bill is OPEN it follows its
 * orders (lines, header and totals are recomputed whenever it is read or edited); once PAID or VOID it is frozen.
 */

type Tx = Prisma.TransactionClient;
const ACTIVE = [...ACTIVE_ORDER_STATUSES] as OrderStatus[];
const MAX_CUSTOM_ITEMS = 30;
const ORDERS_WINDOW_MS = 48 * 3_600_000;

const billInclude = {
  items: { orderBy: [{ isCustom: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }] },
  paidBy: { select: { id: true, name: true } },
  voidedBy: { select: { id: true, name: true } },
} satisfies Prisma.BillInclude;
type BillRow = Prisma.BillGetPayload<{ include: typeof billInclude }>;

/** One transaction at a time per key (a bill, a table, the numbering of a restaurant's year). */
const lock = (tx: Tx, key: string) =>
  tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;

/** JSON with sorted keys, to compare values Postgres may have reordered (jsonb). */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable(o[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(v ?? null);
}

// ---------- gathering what a bill is made of ----------

export async function loadSettings(tx: Tx, restaurantId: string) {
  const r = await tx.restaurant.findFirst({
    where: { id: restaurantId, deletedAt: null },
    select: {
      name: true,
      address: true,
      phone: true,
      logoUrl: true,
      taxPercent: true,
      billing: {
        select: {
          legalName: true,
          billAddress: true,
          billPhone: true,
          gstin: true,
          fssaiNumber: true,
          billFooter: true,
          billPrefix: true,
          pricesIncludeTax: true,
          paperWidth: true,
        },
      },
    },
  });
  if (!r) throw AppError.notFound('Restaurant not found');
  return r;
}
type Settings = Awaited<ReturnType<typeof loadSettings>>;

/** The bill's top block: business name, address, phone, GSTIN (only when GST is charged) and FSSAI. */
export function makeHeader(r: Settings): BillHeaderDto {
  const b = r.billing;
  return {
    name: b?.legalName || r.name,
    address: b?.billAddress || r.address,
    phone: b?.billPhone || r.phone,
    gstin: r.taxPercent > 0 ? (b?.gstin ?? null) : null,
    fssaiNumber: b?.fssaiNumber ?? null,
    logoUrl: r.logoUrl,
    footer: b?.billFooter ?? null,
  };
}

type Target = { restaurantId: string; sessionId: string | null; orderId: string | null };

/** The target's orders that count: everything except cancelled ones. */
function targetOrders(tx: Tx, t: Target) {
  return tx.order.findMany({
    where: {
      restaurantId: t.restaurantId,
      status: { not: 'CANCELLED' },
      ...(t.sessionId ? { sessionId: t.sessionId } : { id: t.orderId ?? '__none__' }),
    },
    select: {
      id: true,
      orderNumber: true,
      status: true,
      source: true,
      orderType: true,
      waiter: { select: { name: true } },
      items: { select: { dishId: true, nameSnapshot: true, pricePaise: true, quantity: true } },
    },
    orderBy: { createdAt: 'asc' },
  });
}
type OrderRow = Awaited<ReturnType<typeof targetOrders>>[number];

/** Same dish at the same price on several orders becomes one line ("Dosa × 3"). */
function aggregateLines(orders: OrderRow[]) {
  const lines = new Map<
    string,
    { dishId: string; name: string; quantity: number; unitPricePaise: number }
  >();
  for (const o of orders) {
    for (const i of o.items) {
      // The name too: "Dry" and "Gravy" can cost the same but are different lines (Prompt 30).
      const key = `${i.dishId}|${i.nameSnapshot}|${i.pricePaise}`;
      const line = lines.get(key);
      if (line) line.quantity += i.quantity;
      else {
        lines.set(key, {
          dishId: i.dishId,
          name: i.nameSnapshot,
          quantity: i.quantity,
          unitPricePaise: i.pricePaise,
        });
      }
    }
  }
  return [...lines.values()];
}

/**
 * Recomputes an OPEN bill from its orders, its custom lines and its discount, and saves it when anything changed
 * (or when `force`). Does nothing for PAID / VOID bills. Call inside a transaction holding the bill's lock.
 */
async function syncBill(tx: Tx, billId: string, opts: { force?: boolean } = {}) {
  const bill = await tx.bill.findUnique({ where: { id: billId }, include: { items: true } });
  if (!bill || bill.status !== 'OPEN') return;

  const [orders, settings, offers] = await Promise.all([
    targetOrders(tx, bill),
    loadSettings(tx, bill.restaurantId),
    runningOffers(bill.restaurantId, tx),
  ]);
  const lines = aggregateLines(orders);
  const customs = bill.items.filter((i) => i.isCustom);
  const subtotalPaise =
    lines.reduce((n, l) => n + l.quantity * l.unitPricePaise, 0) +
    customs.reduce((n, i) => n + i.amountPaise, 0);
  const taxPercent = settings.taxPercent;
  const pricesIncludeTax = settings.billing?.pricesIncludeTax ?? false;
  // The best whole-bill offer, as it stood when the bill was made (a happy hour ending meanwhile doesn't undo it).
  const offer = orderDiscountFor(subtotalPaise, offers, bill.createdAt);
  const calc = computeBillTotals({
    subtotalPaise,
    offerDiscountPaise: offer?.amountPaise ?? 0,
    discount:
      bill.discountKind && bill.discountValue != null
        ? { kind: bill.discountKind, value: bill.discountValue }
        : null,
    taxPercent,
    pricesIncludeTax,
  });
  const header = makeHeader(settings);
  const waiterName = orders.find((o) => o.waiter)?.waiter?.name ?? null;

  const sig = (
    rows: { dishId: string | null; name: string; quantity: number; unitPricePaise: number }[],
  ) =>
    stable(
      rows
        .map((r) => [r.dishId, r.name, r.quantity, r.unitPricePaise])
        .sort((a, b) => stable(a).localeCompare(stable(b))),
    );
  const unchanged =
    !opts.force &&
    sig(bill.items.filter((i) => !i.isCustom)) === sig(lines) &&
    bill.subtotalPaise === calc.subtotalPaise &&
    bill.discountPaise === calc.discountPaise &&
    bill.offerDiscountPaise === calc.offerDiscountPaise &&
    bill.offerName === (offer?.name ?? null) &&
    bill.cgstPaise === calc.cgstPaise &&
    bill.sgstPaise === calc.sgstPaise &&
    bill.taxPaise === calc.taxPaise &&
    bill.roundOffPaise === calc.roundOffPaise &&
    bill.totalPaise === calc.totalPaise &&
    bill.taxPercent === taxPercent &&
    bill.pricesIncludeTax === pricesIncludeTax &&
    bill.waiterName === waiterName &&
    stable(bill.header) === stable(header);
  if (unchanged) return;

  await tx.billItem.deleteMany({ where: { billId, isCustom: false } });
  if (lines.length > 0) {
    await tx.billItem.createMany({
      data: lines.map((l) => ({
        billId,
        dishId: l.dishId,
        name: l.name,
        quantity: l.quantity,
        unitPricePaise: l.unitPricePaise,
        amountPaise: l.quantity * l.unitPricePaise,
      })),
    });
  }
  await tx.bill.update({
    where: { id: billId },
    data: {
      taxPercent,
      pricesIncludeTax,
      subtotalPaise: calc.subtotalPaise,
      discountPaise: calc.discountPaise,
      offerDiscountPaise: calc.offerDiscountPaise,
      offerName: offer?.name ?? null,
      cgstPaise: calc.cgstPaise,
      sgstPaise: calc.sgstPaise,
      taxPaise: calc.taxPaise,
      roundOffPaise: calc.roundOffPaise,
      totalPaise: calc.totalPaise,
      waiterName,
      header: header as unknown as Prisma.InputJsonValue,
    },
  });
}

// ---------- DTOs ----------

function toBillDto(
  b: BillRow,
  ctx: { paperWidth: BillDto['paperWidth']; ordersInProgress: number },
): BillDto {
  const base = b.subtotalPaise - b.offerDiscountPaise - b.discountPaise;
  return {
    id: b.id,
    restaurantId: b.restaurantId,
    status: b.status,
    number: formatBillNumber(b.billPrefix, b.financialYear, b.billNumber),
    financialYear: b.financialYear,
    billNumber: b.billNumber,
    placeLabel: b.placeLabel,
    orderType: b.orderType,
    waiterName: b.waiterName,
    isTable: b.sessionId !== null,
    lines: b.items.map((i) => ({
      id: i.id,
      name: i.name,
      quantity: i.quantity,
      unitPricePaise: i.unitPricePaise,
      amountPaise: i.amountPaise,
      isCustom: i.isCustom,
    })),
    taxPercent: b.taxPercent,
    pricesIncludeTax: b.pricesIncludeTax,
    subtotalPaise: b.subtotalPaise,
    offer:
      b.offerDiscountPaise > 0
        ? { name: b.offerName ?? 'Offer', paise: b.offerDiscountPaise }
        : null,
    discount:
      b.discountKind && b.discountValue != null
        ? {
            kind: b.discountKind,
            value: b.discountValue,
            paise: b.discountPaise,
            reason: b.discountReason,
          }
        : null,
    taxableValuePaise: b.pricesIncludeTax ? base - b.taxPaise : base,
    cgstPaise: b.cgstPaise,
    sgstPaise: b.sgstPaise,
    taxPaise: b.taxPaise,
    roundOffPaise: b.roundOffPaise,
    totalPaise: b.totalPaise,
    totalInWords: amountInWords(b.totalPaise),
    paymentMode: b.paymentMode,
    paidAt: b.paidAt?.toISOString() ?? null,
    paidBy: b.paidBy,
    printedCount: b.printedCount,
    voidReason: b.voidReason,
    voidedAt: b.voidedAt?.toISOString() ?? null,
    voidedBy: b.voidedBy,
    header: b.header as unknown as BillHeaderDto,
    paperWidth: ctx.paperWidth,
    ordersInProgress: ctx.ordersInProgress,
    createdAt: b.createdAt.toISOString(),
  };
}

async function loadBill(tx: Tx, restaurantId: string, id: string) {
  const bill = await tx.bill.findFirst({ where: { id, restaurantId }, include: billInclude });
  if (!bill) throw AppError.notFound('Bill not found');
  return bill;
}

async function dtoOf(restaurantId: string, id: string): Promise<BillDto> {
  const bill = await loadBill(prisma, restaurantId, id);
  const [billing, ordersInProgress] = await Promise.all([
    prisma.restaurantBilling.findUnique({ where: { restaurantId }, select: { paperWidth: true } }),
    prisma.order.count({
      where: {
        restaurantId,
        status: { in: ACTIVE },
        ...(bill.sessionId ? { sessionId: bill.sessionId } : { id: bill.orderId ?? '__none__' }),
      },
    }),
  ]);
  return toBillDto(bill, { paperWidth: billing?.paperWidth ?? 'MM_80', ordersInProgress });
}

function notify(restaurantId: string, billId: string, status: BillStatusDto) {
  emitBillUpdated({ restaurantId, billId, status });
}

// ---------- reading ----------

/** GET /restaurants/:rid/bills/:id — an OPEN bill is brought up to date with its orders first. */
export async function getBill(restaurantId: string, id: string): Promise<BillDto> {
  const bill = await loadBill(prisma, restaurantId, id);
  if (bill.status === 'OPEN') {
    await prisma.$transaction(async (tx) => {
      await lock(tx, `bill:${id}`);
      await syncBill(tx, id);
    });
  }
  return dtoOf(restaurantId, id);
}

/** GET /restaurants/:rid/bills — by IST day, status and search; with the day's paid total. */
export async function listBills(restaurantId: string, query: ListBillsQuery) {
  const dayStart = query.date ? new Date(`${query.date}T00:00:00+05:30`) : null;
  const day: Prisma.BillWhereInput = dayStart
    ? { createdAt: { gte: dayStart, lt: new Date(dayStart.getTime() + 86_400_000) } }
    : {};
  const digits = query.search?.match(/(\d+)$/)?.[1];
  const where: Prisma.BillWhereInput = {
    restaurantId,
    ...day,
    ...(query.status ? { status: query.status } : {}),
    ...(query.search
      ? {
          OR: [
            { placeLabel: { contains: query.search, mode: 'insensitive' } },
            ...(digits ? [{ billNumber: Number(digits) }] : []),
          ],
        }
      : {}),
  };
  const [rows, total, paid, open] = await Promise.all([
    prisma.bill.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      ...pageArgs(query),
      select: {
        id: true,
        billPrefix: true,
        financialYear: true,
        billNumber: true,
        status: true,
        placeLabel: true,
        orderType: true,
        totalPaise: true,
        paymentMode: true,
        createdAt: true,
        paidAt: true,
      },
    }),
    prisma.bill.count({ where }),
    prisma.bill.aggregate({
      where: { restaurantId, ...day, status: 'PAID' },
      _count: { _all: true },
      _sum: { totalPaise: true },
    }),
    prisma.bill.count({ where: { restaurantId, ...day, status: 'OPEN' } }),
  ]);
  const items: BillListItemDto[] = rows.map((r) => ({
    id: r.id,
    number: formatBillNumber(r.billPrefix, r.financialYear, r.billNumber),
    status: r.status,
    placeLabel: r.placeLabel,
    orderType: r.orderType,
    totalPaise: r.totalPaise,
    paymentMode: r.paymentMode,
    createdAt: r.createdAt.toISOString(),
    paidAt: r.paidAt?.toISOString() ?? null,
  }));
  const summary: BillListSummaryDto = {
    paidCount: paid._count._all,
    paidPaise: paid._sum.totalPaise ?? 0,
    openCount: open,
  };
  return { items, summary, meta: pageMeta(query, total) };
}

/** GET /restaurants/:rid/bills/waiting — tables and orders to bill, plus bills not paid yet. */
export async function listWaiting(restaurantId: string): Promise<WaitingBillItemDto[]> {
  const num = (b: { billPrefix: string | null; financialYear: string; billNumber: number }) =>
    formatBillNumber(b.billPrefix, b.financialYear, b.billNumber);
  const billSel = { id: true, billPrefix: true, financialYear: true, billNumber: true };
  const since = new Date(Date.now() - ORDERS_WINDOW_MS);

  const [sessions, orders, openBills] = await Promise.all([
    prisma.tableSession.findMany({
      where: {
        restaurantId,
        closedAt: null,
        orders: { some: { status: { not: 'CANCELLED' } } },
      },
      orderBy: { openedAt: 'asc' },
      select: {
        id: true,
        openedAt: true,
        table: { select: { label: true } },
        orders: {
          where: { status: { not: 'CANCELLED' } },
          select: {
            status: true,
            totalPaise: true,
            orderType: true,
            items: { select: { quantity: true } },
          },
        },
        bills: { where: { status: 'OPEN' }, select: billSel },
      },
    }),
    prisma.order.findMany({
      where: {
        restaurantId,
        sessionId: null,
        status: { not: 'CANCELLED' },
        createdAt: { gte: since },
        bills: { none: { status: 'PAID' } },
      },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        orderNumber: true,
        source: true,
        orderType: true,
        status: true,
        totalPaise: true,
        createdAt: true,
        items: { select: { quantity: true } },
        bills: { where: { status: 'OPEN' }, select: billSel },
      },
    }),
    prisma.bill.findMany({
      where: { restaurantId, status: 'OPEN' },
      orderBy: { createdAt: 'asc' },
      select: {
        ...billSel,
        sessionId: true,
        orderId: true,
        placeLabel: true,
        orderType: true,
        totalPaise: true,
        createdAt: true,
        items: { select: { quantity: true } },
      },
    }),
  ]);

  const out: WaitingBillItemDto[] = [];
  const covered = new Set<string>();
  const qty = (rows: { quantity: number }[]) => rows.reduce((n, i) => n + i.quantity, 0);

  for (const s of sessions) {
    const open = s.bills[0];
    if (open) covered.add(open.id);
    out.push({
      key: `session:${s.id}`,
      kind: 'TABLE',
      sessionId: s.id,
      orderId: null,
      placeLabel: s.table.label,
      orderType: s.orders.every((o) => o.orderType === 'TAKEAWAY') ? 'TAKEAWAY' : 'DINE_IN',
      orderCount: s.orders.length,
      itemCount: s.orders.reduce((n, o) => n + qty(o.items), 0),
      estimatedTotalPaise: s.orders.reduce((n, o) => n + o.totalPaise, 0),
      inProgressCount: s.orders.filter((o) => (ACTIVE as string[]).includes(o.status)).length,
      openedAt: s.openedAt.toISOString(),
      bill: open ? { id: open.id, number: num(open) } : null,
    });
  }
  for (const o of orders) {
    const open = o.bills[0];
    if (open) covered.add(open.id);
    out.push({
      key: `order:${o.id}`,
      kind: 'ORDER',
      sessionId: null,
      orderId: o.id,
      placeLabel: `${ORDER_SOURCE_LABEL[o.source]} #${o.orderNumber}`,
      orderType: o.orderType,
      orderCount: 1,
      itemCount: qty(o.items),
      estimatedTotalPaise: o.totalPaise,
      inProgressCount: (ACTIVE as string[]).includes(o.status) ? 1 : 0,
      openedAt: o.createdAt.toISOString(),
      bill: open ? { id: open.id, number: num(open) } : null,
    });
  }
  // Open bills whose table was closed elsewhere, or whose order is older than the window above.
  for (const b of openBills) {
    if (covered.has(b.id)) continue;
    out.push({
      key: `bill:${b.id}`,
      kind: b.sessionId ? 'TABLE' : 'ORDER',
      sessionId: b.sessionId,
      orderId: b.orderId,
      placeLabel: b.placeLabel,
      orderType: b.orderType,
      orderCount: 0,
      itemCount: qty(b.items),
      estimatedTotalPaise: b.totalPaise,
      inProgressCount: 0,
      openedAt: b.createdAt.toISOString(),
      bill: { id: b.id, number: num(b) },
    });
  }
  return out.sort((a, b) => a.openedAt.localeCompare(b.openedAt));
}

// ---------- creating ----------

/**
 * POST /restaurants/:rid/bills — bills a table (its whole open session) or one order without a table. Idempotent:
 * a target that already has an OPEN or PAID bill returns that bill, so two cashiers can't double-bill it.
 */
export async function createBill(
  req: Request,
  restaurantId: string,
  input: CreateBillInput,
): Promise<BillDto> {
  const result = await prisma.$transaction(async (tx) => {
    const key = (input.sessionId ?? input.orderId)!;
    await lock(tx, `bill-target:${key}`);
    const existing = await tx.bill.findFirst({
      where: {
        restaurantId,
        status: { in: ['OPEN', 'PAID'] },
        ...(input.sessionId ? { sessionId: input.sessionId } : { orderId: input.orderId! }),
      },
      select: { id: true },
    });
    if (existing) return { id: existing.id, created: false };

    let placeLabel: string;
    const target: Target = {
      restaurantId,
      sessionId: input.sessionId ?? null,
      orderId: input.orderId ?? null,
    };
    if (input.sessionId) {
      const session = await tx.tableSession.findFirst({
        where: { id: input.sessionId, restaurantId },
        select: { table: { select: { label: true } } },
      });
      if (!session) throw AppError.notFound('Table session not found');
      placeLabel = session.table.label;
    } else {
      const order = await tx.order.findFirst({
        where: { id: input.orderId!, restaurantId },
        select: { sessionId: true, orderNumber: true, source: true, status: true },
      });
      if (!order) throw AppError.notFound('Order not found');
      if (order.sessionId) {
        throw AppError.badRequest('This order belongs to a table. Bill the table instead.');
      }
      if (order.status === 'CANCELLED') throw AppError.conflict('This order was cancelled');
      placeLabel = `${ORDER_SOURCE_LABEL[order.source]} #${order.orderNumber}`;
    }
    const [orders, settings] = await Promise.all([
      targetOrders(tx, target),
      loadSettings(tx, restaurantId),
    ]);
    if (orders.length === 0) throw AppError.conflict('There is nothing to bill yet');
    const orderType = orders.every((o) => o.orderType === 'TAKEAWAY') ? 'TAKEAWAY' : 'DINE_IN';

    // Next number of the restaurant's financial year; the unique index is the last line of defence.
    const financialYear = financialYearOf(new Date());
    await lock(tx, `bill-number:${restaurantId}:${financialYear}`);
    const last = await tx.bill.aggregate({
      where: { restaurantId, financialYear },
      _max: { billNumber: true },
    });
    const lines = aggregateLines(orders);
    const pricesIncludeTax = settings.billing?.pricesIncludeTax ?? false;
    const subtotalPaise = lines.reduce((n, l) => n + l.quantity * l.unitPricePaise, 0);
    const offer = orderDiscountFor(
      subtotalPaise,
      await runningOffers(restaurantId, tx),
      new Date(),
    );
    const calc = computeBillTotals({
      subtotalPaise,
      offerDiscountPaise: offer?.amountPaise ?? 0,
      discount: null,
      taxPercent: settings.taxPercent,
      pricesIncludeTax,
    });
    const bill = await tx.bill.create({
      data: {
        restaurantId,
        financialYear,
        billNumber: (last._max.billNumber ?? 0) + 1,
        billPrefix: settings.billing?.billPrefix ?? null,
        sessionId: target.sessionId,
        orderId: target.orderId,
        orderType,
        placeLabel,
        waiterName: orders.find((o) => o.waiter)?.waiter?.name ?? null,
        taxPercent: settings.taxPercent,
        pricesIncludeTax,
        subtotalPaise: calc.subtotalPaise,
        discountPaise: 0,
        offerDiscountPaise: calc.offerDiscountPaise,
        offerName: offer?.name ?? null,
        cgstPaise: calc.cgstPaise,
        sgstPaise: calc.sgstPaise,
        taxPaise: calc.taxPaise,
        roundOffPaise: calc.roundOffPaise,
        totalPaise: calc.totalPaise,
        header: makeHeader(settings) as unknown as Prisma.InputJsonValue,
        createdById: req.auth!.userId,
        items: {
          create: lines.map((l) => ({
            dishId: l.dishId,
            name: l.name,
            quantity: l.quantity,
            unitPricePaise: l.unitPricePaise,
            amountPaise: l.quantity * l.unitPricePaise,
          })),
        },
      },
      select: { id: true, billNumber: true },
    });
    await logActivity(
      req,
      {
        action: 'bill.create',
        entityType: 'Bill',
        entityId: bill.id,
        restaurantId,
        meta: {
          number: formatBillNumber(
            settings.billing?.billPrefix ?? null,
            financialYear,
            bill.billNumber,
          ),
          place: placeLabel,
          totalPaise: calc.totalPaise,
        },
      },
      tx,
    );
    return { id: bill.id, created: true };
  });
  if (result.created) notify(restaurantId, result.id, 'OPEN');
  // An existing open bill is first brought up to date with its orders (more may have been ordered since).
  return result.created ? dtoOf(restaurantId, result.id) : getBill(restaurantId, result.id);
}

// ---------- editing an OPEN bill ----------

/** Runs `change` on an OPEN bill under its lock, then brings it up to date and returns it. */
async function editOpenBill(
  restaurantId: string,
  id: string,
  change: (tx: Tx, bill: BillRow) => Promise<void>,
): Promise<BillDto> {
  await prisma.$transaction(async (tx) => {
    await lock(tx, `bill:${id}`);
    const bill = await loadBill(tx, restaurantId, id);
    if (bill.status !== 'OPEN') {
      throw AppError.conflict(
        bill.status === 'PAID' ? 'This bill is already paid' : 'This bill was voided',
      );
    }
    await change(tx, bill);
    await syncBill(tx, id, { force: true });
  });
  notify(restaurantId, id, 'OPEN');
  return dtoOf(restaurantId, id);
}

/** POST …/items — a custom line (Owner, Manager). */
export async function addItem(
  req: Request,
  restaurantId: string,
  id: string,
  input: AddBillItemInput,
): Promise<BillDto> {
  return editOpenBill(restaurantId, id, async (tx, bill) => {
    if (bill.items.filter((i) => i.isCustom).length >= MAX_CUSTOM_ITEMS) {
      throw AppError.badRequest(`A bill can have at most ${MAX_CUSTOM_ITEMS} custom items`);
    }
    await tx.billItem.create({
      data: {
        billId: id,
        name: input.name,
        quantity: input.quantity,
        unitPricePaise: input.unitPricePaise,
        amountPaise: input.quantity * input.unitPricePaise,
        isCustom: true,
      },
    });
    await logActivity(
      req,
      {
        action: 'bill.item.add',
        entityType: 'Bill',
        entityId: id,
        restaurantId,
        meta: {
          number: formatBillNumber(bill.billPrefix, bill.financialYear, bill.billNumber),
          item: input.name,
          quantity: input.quantity,
          unitPricePaise: input.unitPricePaise,
        },
      },
      tx,
    );
  });
}

/** DELETE …/items/:itemId — only custom lines; order items go away by cancelling the order. */
export async function removeItem(
  req: Request,
  restaurantId: string,
  id: string,
  itemId: string,
): Promise<BillDto> {
  return editOpenBill(restaurantId, id, async (tx, bill) => {
    const item = bill.items.find((i) => i.id === itemId);
    if (!item) throw AppError.notFound('Bill line not found');
    if (!item.isCustom) {
      throw AppError.badRequest(
        'Items from orders can’t be removed here. Cancel the order instead.',
      );
    }
    await tx.billItem.delete({ where: { id: itemId } });
    await logActivity(
      req,
      {
        action: 'bill.item.remove',
        entityType: 'Bill',
        entityId: id,
        restaurantId,
        meta: {
          number: formatBillNumber(bill.billPrefix, bill.financialYear, bill.billNumber),
          item: item.name,
          amountPaise: item.amountPaise,
        },
      },
      tx,
    );
  });
}

/** PUT …/discount — a percentage or an amount, with a reason (Owner, Manager). */
export async function setDiscount(
  req: Request,
  restaurantId: string,
  id: string,
  input: SetDiscountInput,
): Promise<BillDto> {
  return editOpenBill(restaurantId, id, async (tx, bill) => {
    const percent = input.percent !== undefined;
    const value = percent ? Math.round(input.percent! * 100) : input.amountPaise!;
    if (!percent && value > bill.subtotalPaise) {
      throw AppError.badRequest('The discount is more than the bill');
    }
    await tx.bill.update({
      where: { id },
      data: {
        discountKind: percent ? 'PERCENT' : 'AMOUNT',
        discountValue: value,
        discountReason: input.reason,
      },
    });
    await logActivity(
      req,
      {
        action: 'bill.discount',
        entityType: 'Bill',
        entityId: id,
        restaurantId,
        meta: {
          number: formatBillNumber(bill.billPrefix, bill.financialYear, bill.billNumber),
          ...(percent ? { percent: input.percent } : { amountPaise: value }),
          wasPaise: bill.discountPaise,
          reason: input.reason,
        },
      },
      tx,
    );
  });
}

/** DELETE …/discount */
export async function clearDiscount(
  req: Request,
  restaurantId: string,
  id: string,
): Promise<BillDto> {
  return editOpenBill(restaurantId, id, async (tx, bill) => {
    if (!bill.discountKind) return;
    await tx.bill.update({
      where: { id },
      data: { discountKind: null, discountValue: null, discountReason: null },
    });
    await logActivity(
      req,
      {
        action: 'bill.discount.clear',
        entityType: 'Bill',
        entityId: id,
        restaurantId,
        meta: {
          number: formatBillNumber(bill.billPrefix, bill.financialYear, bill.billNumber),
          wasPaise: bill.discountPaise,
        },
      },
      tx,
    );
  });
}

// ---------- print, pay, void ----------

/** POST …/print — counts a print (reprints included) and returns the bill as it is now. */
export async function recordPrint(
  req: Request,
  restaurantId: string,
  id: string,
): Promise<BillDto> {
  await prisma.$transaction(async (tx) => {
    await lock(tx, `bill:${id}`);
    const bill = await loadBill(tx, restaurantId, id);
    if (bill.status === 'VOID') throw AppError.conflict('A voided bill can’t be printed');
    await syncBill(tx, id);
    const updated = await tx.bill.update({
      where: { id },
      data: { printedCount: { increment: 1 } },
      select: { printedCount: true },
    });
    await logActivity(
      req,
      {
        action: 'bill.print',
        entityType: 'Bill',
        entityId: id,
        restaurantId,
        meta: {
          number: formatBillNumber(bill.billPrefix, bill.financialYear, bill.billNumber),
          count: updated.printedCount,
        },
      },
      tx,
    );
  });
  return dtoOf(restaurantId, id);
}

/**
 * POST …/pay — records how the guest paid (cash, UPI, card, other); Scanzaa never takes the money. A table's bill
 * can only be paid once its orders are served or cancelled; paying closes the table session and completes the
 * served orders. Orders without a table can be paid at any time (kiosk, counter).
 */
export async function markPaid(
  req: Request,
  restaurantId: string,
  id: string,
  input: PayBillInput,
): Promise<BillDto> {
  const completedIds = await prisma.$transaction(async (tx) => {
    await lock(tx, `bill:${id}`);
    const first = await loadBill(tx, restaurantId, id);
    if (first.status !== 'OPEN') {
      throw AppError.conflict(
        first.status === 'PAID' ? 'This bill is already paid' : 'This bill was voided',
      );
    }
    await syncBill(tx, id); // pay what is on the orders right now
    const bill = await loadBill(tx, restaurantId, id);
    if (bill.items.length === 0) throw AppError.conflict('There is nothing on this bill');

    const orders = await targetOrders(tx, bill);
    const inProgress = bill.sessionId
      ? orders.filter((o) => (ACTIVE as string[]).includes(o.status))
      : [];
    if (inProgress.length > 0) {
      throw AppError.conflict(
        `${inProgress.length} order(s) are still being prepared or served. Serve or cancel them first.`,
        {
          orders: inProgress.map((o) => ({
            id: o.id,
            orderNumber: o.orderNumber,
            status: o.status,
          })),
        },
      );
    }
    const served = orders.filter((o) => o.status === 'SERVED').map((o) => o.id);
    if (served.length > 0) {
      await tx.order.updateMany({ where: { id: { in: served } }, data: { status: 'COMPLETED' } });
    }
    let sessionClosed = false;
    if (bill.sessionId) {
      const closed = await tx.tableSession.updateMany({
        where: { id: bill.sessionId, closedAt: null },
        data: { closedAt: new Date() },
      });
      sessionClosed = closed.count > 0;
    }
    await tx.bill.update({
      where: { id },
      data: {
        status: 'PAID',
        paymentMode: input.paymentMode,
        paidAt: new Date(),
        paidById: req.auth!.userId,
      },
    });
    await logActivity(
      req,
      {
        action: 'bill.pay',
        entityType: 'Bill',
        entityId: id,
        restaurantId,
        meta: {
          number: formatBillNumber(bill.billPrefix, bill.financialYear, bill.billNumber),
          place: bill.placeLabel,
          totalPaise: bill.totalPaise,
          paymentMode: input.paymentMode,
          sessionClosed,
        },
      },
      tx,
    );
    return served;
  });
  notify(restaurantId, id, 'PAID');
  await emitOrdersUpdated(restaurantId, completedIds);
  return dtoOf(restaurantId, id);
}

/** POST …/void — cancels a bill (open or paid) with a reason; it keeps its number (Owner, Manager). */
export async function voidBill(
  req: Request,
  restaurantId: string,
  id: string,
  input: VoidBillInput,
): Promise<BillDto> {
  await prisma.$transaction(async (tx) => {
    await lock(tx, `bill:${id}`);
    const bill = await loadBill(tx, restaurantId, id);
    if (bill.status === 'VOID') throw AppError.conflict('This bill was already voided');
    await tx.bill.update({
      where: { id },
      data: {
        status: 'VOID',
        voidReason: input.reason,
        voidedAt: new Date(),
        voidedById: req.auth!.userId,
      },
    });
    await logActivity(
      req,
      {
        action: 'bill.void',
        entityType: 'Bill',
        entityId: id,
        restaurantId,
        meta: {
          number: formatBillNumber(bill.billPrefix, bill.financialYear, bill.billNumber),
          wasPaid: bill.status === 'PAID',
          totalPaise: bill.totalPaise,
          reason: input.reason,
        },
      },
      tx,
    );
  });
  notify(restaurantId, id, 'VOID');
  return dtoOf(restaurantId, id);
}

// ---------- counter quick bill (Prompt 25) ----------

/** GET /restaurants/:rid/bills/menu — what the counter can sell: available dishes by category. */
export async function billMenu(restaurantId: string): Promise<BillMenuDto> {
  const categories = await prisma.menuCategory.findMany({
    where: { restaurantId, isActive: true, deletedAt: null },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    select: {
      id: true,
      name: true,
      dishes: {
        where: { deletedAt: null, isAvailable: true },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        select: {
          id: true,
          name: true,
          priceInPaise: true,
          isVeg: true,
          pricing: true,
          dishType: true,
          typeTag: true,
          specialPriceInPaise: true,
          availableFrom: true,
          availableTo: true,
          options: { select: { name: true, priceInPaise: true }, orderBy: { sortOrder: 'asc' } },
        },
      },
    },
  });
  const offers = await runningOffers(restaurantId);
  const today = istDateString();
  const ymd = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
  return {
    offers,
    categories: categories
      .map((c) => ({
        ...c,
        dishes: c.dishes
          .map((d) => ({
            ...d,
            availableFrom: ymd(d.availableFrom),
            availableTo: ymd(d.availableTo),
          }))
          .filter((d) => isInSeason(d, today)),
      }))
      .filter((c) => c.dishes.length > 0),
  };
}

/**
 * POST /restaurants/:rid/bills/quick — a walk-in or phone order: places a COUNTER order and bills it. Custom items
 * (not on the menu) need the right to adjust bills. If the bill can't be made after the order was placed, the
 * order still shows under "To bill", so nothing is lost.
 */
export async function quickBill(
  req: Request,
  restaurantId: string,
  input: QuickBillInput,
): Promise<BillDto> {
  const customs = input.customItems ?? [];
  if (
    customs.length > 0 &&
    !canAny([req.auth!.platformRole, req.auth!.restaurantRole], Permission.BILLING_ADJUST)
  ) {
    throw AppError.forbidden('Only the owner or a manager can add items that are not on the menu');
  }
  const { orderId, sessionId } = await placeCounterOrder(req, restaurantId, {
    items: input.items,
    orderType: input.orderType,
    tableId: input.tableId,
    sendToKitchen: input.sendToKitchen,
    customerName: input.customerName,
    customerPhone: input.customerPhone,
    note: input.note,
  });
  const bill = await createBill(req, restaurantId, sessionId ? { sessionId } : { orderId });
  let latest = bill;
  for (const c of customs) latest = await addItem(req, restaurantId, bill.id, c);
  await logActivity(req, {
    action: 'bill.quick',
    entityType: 'Bill',
    entityId: bill.id,
    restaurantId,
    meta: {
      number: bill.number,
      orderType: input.orderType,
      tableId: input.tableId ?? null,
      sendToKitchen: input.sendToKitchen,
      customItems: customs.length,
    },
  });
  return latest;
}
