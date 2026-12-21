import {
  applyLineOffers,
  comboName,
  type ComboItemDto,
  dishChoices,
  isInSeason,
  lineName,
  actingRestaurantRole,
  ACTIVE_ORDER_STATUSES,
  canTransitionOrder,
  isValidOrderTransition,
  ORDER_ITEM_TRANSITIONS,
  orderTotals,
  toPublicOrder,
  type BillSummaryDto,
  type BillTotals,
  type CallWaiterResult,
  type KioskOrderResultDto,
  type OrderDto,
  type OrderItemStatus,
  type OrderSource,
  type OrderStatus,
  type OrderType,
  type PublicOrderDto,
  type PublicSessionOrdersDto,
} from '@scanzaa/shared';
import type { Prisma } from '@prisma/client';
import type { Request } from 'express';
import { logActivity } from '../../lib/activity';
import { prisma } from '../../lib/prisma';
import {
  emitOrderCreated,
  emitOrderItemUpdated,
  emitOrderUpdated,
  emitTableCalled,
} from '../../sockets/events';
import { AppError } from '../../utils/AppError';
import { pageArgs, pageMeta } from '../../utils/pagination';
import { dateOnly, istDateString } from '../../utils/time';
import { runningOffers } from '../offers/offers.service';
import { getPublicRestaurant } from '../restaurants/restaurants.service';
import { lockTableSessions, openSessionTx } from '../tables/tables.service';
import type {
  AssignWaiterInput,
  CreatePublicOrderInput,
  CreateStaffOrderInput,
  ListOrdersQuery,
  UpdateOrderStatusInput,
} from './orders.schema';

// Every staff query filters by restaurantId (Rule 6); public endpoints resolve the restaurant from the QR token.

/** A closed bill stays visible to the table for this long (customer checking what they paid). */
const CLOSED_SESSION_VISIBLE_MS = 2 * 60 * 60 * 1000;

const orderSelect = {
  id: true,
  restaurantId: true,
  orderNumber: true,
  orderDate: true,
  status: true,
  source: true,
  orderType: true,
  sessionId: true,
  customerName: true,
  customerPhone: true,
  note: true,
  subtotalPaise: true,
  taxPaise: true,
  totalPaise: true,
  cancelReason: true,
  createdAt: true,
  updatedAt: true,
  servedAt: true,
  session: { select: { table: { select: { id: true, label: true } } } },
  waiter: { select: { id: true, name: true } },
  servedBy: { select: { id: true, name: true } },
  items: {
    select: {
      id: true,
      dishId: true,
      nameSnapshot: true,
      pricePaise: true,
      quantity: true,
      note: true,
      status: true,
    },
    orderBy: { id: 'asc' },
  },
} satisfies Prisma.OrderSelect;
type OrderRow = Prisma.OrderGetPayload<{ select: typeof orderSelect }>;

function toOrderDto(o: OrderRow): OrderDto {
  return {
    id: o.id,
    orderNumber: o.orderNumber,
    orderDate: o.orderDate.toISOString().slice(0, 10),
    status: o.status,
    source: o.source,
    orderType: o.orderType,
    sessionId: o.sessionId,
    table: o.session?.table ?? null,
    waiter: o.waiter,
    servedBy: o.servedBy,
    customerName: o.customerName,
    customerPhone: o.customerPhone,
    note: o.note,
    subtotalPaise: o.subtotalPaise,
    taxPaise: o.taxPaise,
    totalPaise: o.totalPaise,
    cancelReason: o.cancelReason,
    items: o.items.map((i) => ({
      id: i.id,
      dishId: i.dishId,
      name: i.nameSnapshot,
      pricePaise: i.pricePaise,
      quantity: i.quantity,
      note: i.note,
      status: i.status,
      lineTotalPaise: i.pricePaise * i.quantity,
    })),
    createdAt: o.createdAt.toISOString(),
    updatedAt: o.updatedAt.toISOString(),
    servedAt: o.servedAt?.toISOString() ?? null,
  };
}

const toPublicOrderDto = (o: OrderRow): PublicOrderDto => toPublicOrder(toOrderDto(o));

function totalsOf(
  orders: { status: OrderStatus; subtotalPaise: number; taxPaise: number; totalPaise: number }[],
) {
  return orders
    .filter((o) => o.status !== 'CANCELLED')
    .reduce<BillTotals>(
      (t, o) => ({
        subtotalPaise: t.subtotalPaise + o.subtotalPaise,
        taxPaise: t.taxPaise + o.taxPaise,
        totalPaise: t.totalPaise + o.totalPaise,
      }),
      { subtotalPaise: 0, taxPaise: 0, totalPaise: 0 },
    );
}

// ---------- placing orders ----------

type Line = {
  dishId: string;
  quantity: number;
  option?: string | undefined;
  note?: string | undefined;
};

/** Server-side prices (never the client's): snapshot name + price, compute tax. */
async function priceLines(
  restaurantId: string,
  lines: Line[],
  taxPercent: number,
  pricesIncludeTax = false,
) {
  const ids = [...new Set(lines.map((l) => l.dishId))];
  const dishes = await prisma.dish.findMany({
    where: { id: { in: ids }, restaurantId },
    select: {
      id: true,
      name: true,
      priceInPaise: true,
      isAvailable: true,
      deletedAt: true,
      categoryId: true,
      comboItems: true,
      category: { select: { isActive: true, deletedAt: true } },
      pricing: true,
      dishType: true,
      typeTag: true,
      specialPriceInPaise: true,
      availableFrom: true,
      availableTo: true,
      options: { select: { name: true, priceInPaise: true }, orderBy: { sortOrder: 'asc' } },
    },
  });
  const today = istDateString();
  const ymd = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
  const fields = (d: (typeof dishes)[number]) => ({
    ...d,
    availableFrom: ymd(d.availableFrom),
    availableTo: ymd(d.availableTo),
  });
  const byId = new Map(dishes.map((d) => [d.id, d]));
  const unavailable = ids.filter((id) => {
    const d = byId.get(id);
    return (
      !d ||
      d.deletedAt ||
      !d.isAvailable ||
      !d.category.isActive ||
      d.category.deletedAt ||
      !isInSeason(fields(d), today)
    );
  });
  if (unavailable.length > 0) {
    throw new AppError(409, 'DISH_UNAVAILABLE', 'Some dishes are not available right now', {
      dishIds: unavailable,
      names: unavailable.map((id) => byId.get(id)?.name).filter(Boolean),
    });
  }
  const priced = lines.map((l) => {
    const d = byId.get(l.dishId)!;
    // Dishes with choices (portions, dry / gravy, regular / special) are priced by the chosen option.
    const choices = dishChoices(fields(d));
    const chosen = choices.length
      ? choices.find((c) => c.name.toLowerCase() === l.option?.trim().toLowerCase())
      : undefined;
    if (choices.length && !chosen) {
      throw new AppError(
        400,
        'INVALID_OPTION',
        l.option
          ? `"${l.option}" is not an option for ${d.name} any more. Please choose again.`
          : `Choose an option for ${d.name}: ${choices.map((c) => c.name).join(', ')}`,
        { dishId: d.id, options: choices.map((c) => c.name) },
      );
    }
    return {
      dishId: d.id,
      categoryId: d.categoryId,
      name: lineName(comboName(d.name, d.comboItems as ComboItemDto[] | null), chosen?.name),
      optionName: chosen?.name ?? null,
      unitPaise: chosen?.priceInPaise ?? d.priceInPaise,
      quantity: l.quantity,
      note: l.note ?? null,
    };
  });
  // Offers running right now (Prompt 31): price cuts, then "buy X get Y free" (free units become their own line).
  const offered = applyLineOffers(priced, await runningOffers(restaurantId), new Date()).lines;
  const items = offered.map((l) => ({
    dishId: l.dishId,
    nameSnapshot: l.free ? `${l.name} (free)` : l.name,
    optionName: l.optionName,
    pricePaise: l.pricePaise,
    listPricePaise: l.pricePaise !== l.listPricePaise ? l.listPricePaise : null,
    offerName: l.offerName,
    quantity: l.quantity,
    note: l.note,
  }));
  const subtotalPaise = items.reduce((sum, i) => sum + i.pricePaise * i.quantity, 0);
  // Menu prices that already include GST: the total is the price, the tax inside it is shown (Prompt 24).
  const { taxPaise, totalPaise } = orderTotals(subtotalPaise, taxPercent, pricesIncludeTax);
  return { items, subtotalPaise, taxPaise, totalPaise };
}

type NewOrder = {
  restaurantId: string;
  /** null: kiosk / takeaway / counter order without a table (Prompt 22) — no table session. */
  tableId: string | null;
  orderType?: OrderType;
  source: OrderSource;
  status: OrderStatus;
  waiterId: string | null;
  /** The kiosk that placed it (Prompt 26). */
  kioskDeviceId?: string | undefined;
  customerName?: string | undefined;
  customerPhone?: string | undefined;
  note?: string | undefined;
  priced: Awaited<ReturnType<typeof priceLines>>;
};

/**
 * One transaction: open/join the table session (table lock), then take the next daily number under a
 * per-restaurant-per-IST-day lock (the unique index is the last line of defence).
 */
async function insertOrder(o: NewOrder, log?: { req: Request }) {
  return prisma.$transaction(async (tx) => {
    const sessionId = o.tableId ? await openSessionTx(tx, o.restaurantId, o.tableId) : null;
    const ymd = istDateString();
    const orderDate = dateOnly(ymd);
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`order-number:${o.restaurantId}:${ymd}`}))`;
    const last = await tx.order.aggregate({
      where: { restaurantId: o.restaurantId, orderDate },
      _max: { orderNumber: true },
    });
    const order = await tx.order.create({
      data: {
        restaurantId: o.restaurantId,
        sessionId,
        orderDate,
        orderNumber: (last._max.orderNumber ?? 0) + 1,
        status: o.status,
        source: o.source,
        orderType: o.orderType ?? 'DINE_IN',
        waiterId: o.waiterId,
        kioskDeviceId: o.kioskDeviceId ?? null,
        customerName: o.customerName ?? null,
        customerPhone: o.customerPhone ?? null,
        note: o.note ?? null,
        subtotalPaise: o.priced.subtotalPaise,
        taxPaise: o.priced.taxPaise,
        totalPaise: o.priced.totalPaise,
        items: { create: o.priced.items },
      },
      select: orderSelect,
    });
    if (log) {
      await logActivity(
        log.req,
        {
          action: 'order.create',
          entityType: 'Order',
          entityId: order.id,
          restaurantId: o.restaurantId,
          meta: {
            orderNumber: order.orderNumber,
            tableId: o.tableId,
            totalPaise: order.totalPaise,
          },
        },
        tx,
      );
    }
    return order;
  });
}

async function tableByToken(qrToken: string) {
  const t = await prisma.table.findUnique({
    where: { qrToken },
    select: {
      id: true,
      label: true,
      isActive: true,
      restaurantId: true,
      restaurant: { select: { slug: true } },
    },
  });
  if (!t)
    throw AppError.notFound('This QR code is no longer valid. Please ask the staff for help.');
  const restaurant = await getPublicRestaurant(t.restaurant.slug); // 404 / RESTAURANT_UNAVAILABLE
  if (!t.isActive) {
    throw new AppError(
      404,
      'TABLE_UNAVAILABLE',
      'This table is not taking orders right now. Please ask the staff.',
    );
  }
  return { table: t, restaurant };
}

/** Customer order from the table QR. */
export async function placePublicOrder(
  qrToken: string,
  input: CreatePublicOrderInput,
): Promise<PublicOrderDto> {
  const { table, restaurant } = await tableByToken(qrToken);
  if (!restaurant.qrOrdering) {
    throw new AppError(403, 'ORDERING_DISABLED', 'Please ask a waiter to take your order');
  }
  const priced = await priceLines(
    table.restaurantId,
    input.items,
    restaurant.taxPercent,
    restaurant.pricesIncludeTax,
  );
  const order = await insertOrder({
    restaurantId: table.restaurantId,
    tableId: table.id,
    source: 'CUSTOMER_QR',
    status: 'PLACED',
    waiterId: null,
    customerName: input.customerName,
    customerPhone: input.customerPhone,
    note: input.note,
    priced,
  });
  emitOrderCreated({ restaurantId: table.restaurantId, order: toOrderDto(order) });
  return toPublicOrderDto(order);
}

/** Waiter mode: staff take the order at the table, so it starts ACCEPTED. */
export async function placeStaffOrder(
  req: Request,
  restaurantId: string,
  input: CreateStaffOrderInput,
) {
  const r = await prisma.restaurant.findFirst({
    where: { id: restaurantId, deletedAt: null },
    select: {
      status: true,
      waiterOrdering: true,
      taxPercent: true,
      billing: { select: { pricesIncludeTax: true } },
    },
  });
  if (!r) throw AppError.notFound('Restaurant not found');
  if (r.status !== 'ACTIVE')
    throw new AppError(409, 'RESTAURANT_UNAVAILABLE', 'This restaurant is not live');
  if (!r.waiterOrdering) {
    throw new AppError(
      403,
      'ORDERING_DISABLED',
      'Waiter ordering is turned off for this restaurant',
    );
  }
  const table = await prisma.table.findFirst({
    where: { id: input.tableId, restaurantId },
    select: { id: true, isActive: true },
  });
  if (!table) throw AppError.notFound('Table not found');
  if (!table.isActive) throw new AppError(409, 'TABLE_UNAVAILABLE', 'This table is disabled');

  const priced = await priceLines(
    restaurantId,
    input.items,
    r.taxPercent,
    r.billing?.pricesIncludeTax ?? false,
  );
  const order = await insertOrder(
    {
      restaurantId,
      tableId: table.id,
      source: 'WAITER',
      status: 'ACCEPTED',
      waiterId: req.auth!.userId,
      customerName: input.customerName,
      customerPhone: input.customerPhone,
      note: input.note,
      priced,
    },
    { req },
  );
  const dto = toOrderDto(order);
  emitOrderCreated({ restaurantId, order: dto });
  return dto;
}

/**
 * Counter order (Prompt 25): a walk-in or phone order taken by billing staff. Source COUNTER. With "send to
 * kitchen" it starts ACCEPTED and shows on the kitchen screen; without, it starts SERVED (nothing to cook, only
 * to bill) and becomes COMPLETED when its bill is paid. A table (dine in) puts it in that table's session.
 */
export async function placeCounterOrder(
  req: Request,
  restaurantId: string,
  input: {
    items: Line[];
    orderType: OrderType;
    tableId?: string | undefined;
    sendToKitchen: boolean;
    customerName?: string | undefined;
    customerPhone?: string | undefined;
    note?: string | undefined;
  },
): Promise<{ orderId: string; sessionId: string | null }> {
  const r = await prisma.restaurant.findFirst({
    where: { id: restaurantId, deletedAt: null },
    select: { status: true, taxPercent: true, billing: { select: { pricesIncludeTax: true } } },
  });
  if (!r) throw AppError.notFound('Restaurant not found');
  if (r.status !== 'ACTIVE')
    throw new AppError(409, 'RESTAURANT_UNAVAILABLE', 'This restaurant is not live');
  let tableId: string | null = null;
  if (input.tableId) {
    const table = await prisma.table.findFirst({
      where: { id: input.tableId, restaurantId },
      select: { id: true, isActive: true },
    });
    if (!table) throw AppError.notFound('Table not found');
    if (!table.isActive) throw new AppError(409, 'TABLE_UNAVAILABLE', 'This table is disabled');
    tableId = table.id;
  }
  const priced = await priceLines(
    restaurantId,
    input.items,
    r.taxPercent,
    r.billing?.pricesIncludeTax ?? false,
  );
  const order = await insertOrder(
    {
      restaurantId,
      tableId,
      orderType: input.orderType,
      source: 'COUNTER',
      status: input.sendToKitchen ? 'ACCEPTED' : 'SERVED',
      waiterId: null,
      customerName: input.customerName,
      customerPhone: input.customerPhone,
      note: input.note,
      priced,
    },
    { req },
  );
  if (input.sendToKitchen) emitOrderCreated({ restaurantId, order: toOrderDto(order) });
  return { orderId: order.id, sessionId: order.sessionId };
}

/**
 * Kiosk order (Prompt 26). The device was checked by the kiosk module; the restaurant must still have kiosk
 * ordering on and be live. No table and no session: the guest gets a number and pays at the counter. It starts
 * PLACED like a QR order, so staff confirm it on the Live orders screen before the kitchen cooks.
 */
export async function placeKioskOrder(
  restaurantId: string,
  kioskDeviceId: string,
  input: { items: Line[]; orderType: OrderType; customerName?: string | undefined },
): Promise<KioskOrderResultDto> {
  const r = await prisma.restaurant.findFirst({
    where: { id: restaurantId, deletedAt: null },
    select: {
      status: true,
      kioskOrdering: true,
      taxPercent: true,
      billing: { select: { pricesIncludeTax: true } },
    },
  });
  if (!r) throw AppError.notFound('Restaurant not found');
  if (r.status !== 'ACTIVE')
    throw new AppError(409, 'RESTAURANT_UNAVAILABLE', 'This restaurant is not taking orders now');
  if (!r.kioskOrdering) throw new AppError(403, 'ORDERING_DISABLED', 'Please order at the counter');
  const priced = await priceLines(
    restaurantId,
    input.items,
    r.taxPercent,
    r.billing?.pricesIncludeTax ?? false,
  );
  const order = await insertOrder({
    restaurantId,
    tableId: null,
    orderType: input.orderType,
    source: 'KIOSK',
    status: 'PLACED',
    waiterId: null,
    kioskDeviceId,
    customerName: input.customerName,
    priced,
  });
  emitOrderCreated({ restaurantId, order: toOrderDto(order) });
  return {
    orderId: order.id,
    orderNumber: order.orderNumber,
    orderType: order.orderType,
    subtotalPaise: order.subtotalPaise,
    taxPaise: order.taxPaise,
    totalPaise: order.totalPaise,
  };
}

// ---------- staff reads ----------

export async function listOrders(restaurantId: string, q: ListOrdersQuery) {
  const active = ACTIVE_ORDER_STATUSES as OrderStatus[];
  const status: Prisma.OrderWhereInput['status'] = q.active
    ? q.status
      ? active.includes(q.status)
        ? q.status
        : { in: [] }
      : { in: active }
    : q.status;
  const where: Prisma.OrderWhereInput = {
    restaurantId,
    ...(status !== undefined ? { status } : {}),
    ...(q.source ? { source: q.source } : {}),
    ...(q.orderType ? { orderType: q.orderType } : {}),
    ...(q.waiterId ? { waiterId: q.waiterId } : {}),
    ...(q.sessionId ? { sessionId: q.sessionId } : {}),
    ...(q.tableId ? { session: { tableId: q.tableId } } : {}),
    ...(q.date ? { orderDate: dateOnly(q.date) } : {}),
    ...(q.from || q.to
      ? {
          createdAt: {
            ...(q.from ? { gte: new Date(q.from) } : {}),
            ...(q.to ? { lte: new Date(q.to) } : {}),
          },
        }
      : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.order.findMany({
      where,
      select: orderSelect,
      orderBy: { createdAt: q.sort },
      ...pageArgs(q),
    }),
    prisma.order.count({ where }),
  ]);
  return { items: rows.map(toOrderDto), meta: pageMeta(q, total) };
}

export async function getOrder(restaurantId: string, id: string) {
  const o = await prisma.order.findFirst({ where: { id, restaurantId }, select: orderSelect });
  if (!o) throw AppError.notFound('Order not found');
  return toOrderDto(o);
}

// ---------- status changes ----------

export async function updateOrderStatus(
  req: Request,
  restaurantId: string,
  id: string,
  input: UpdateOrderStatusInput,
) {
  const auth = req.auth!;
  const current = await prisma.order.findFirst({
    where: { id, restaurantId },
    select: { status: true, orderNumber: true },
  });
  if (!current) throw AppError.notFound('Order not found');
  const from = current.status;
  const to = input.status;
  if (!isValidOrderTransition(from, to)) {
    throw AppError.conflict(`An order can't go from ${from} to ${to}`, { from, to });
  }
  if (!canTransitionOrder(actingRestaurantRole(auth.platformRole, auth.restaurantRole), from, to)) {
    throw AppError.forbidden(`You can't move an order from ${from} to ${to}`);
  }

  const order = await prisma.$transaction(async (tx) => {
    // Compare-and-set on the old status: two people tapping at once can't both win.
    const res = await tx.order.updateMany({
      where: { id, restaurantId, status: from },
      data: {
        status: to,
        ...(to === 'SERVED' ? { servedAt: new Date(), servedById: auth.userId } : {}),
        ...(to === 'CANCELLED' ? { cancelReason: input.reason ?? null } : {}),
      },
    });
    if (res.count === 0)
      throw AppError.conflict(
        'This order was just updated by someone else. Refresh and try again.',
      );
    if (to === 'READY') {
      await tx.orderItem.updateMany({
        where: { orderId: id, status: { not: 'READY' } },
        data: { status: 'READY' },
      });
    }
    await logActivity(
      req,
      {
        action: 'order.status',
        entityType: 'Order',
        entityId: id,
        restaurantId,
        meta: {
          orderNumber: current.orderNumber,
          diff: [{ field: 'status', from, to }],
          ...(input.reason ? { reason: input.reason } : {}),
        },
      },
      tx,
    );
    return tx.order.findUniqueOrThrow({ where: { id }, select: orderSelect });
  });
  const dto = toOrderDto(order);
  emitOrderUpdated({ restaurantId, order: dto });
  return dto;
}

/**
 * Manager board: hand an active order to another waiter (or unassign it). Only active WAITER members of this
 * restaurant can be given orders; finished orders keep who served them.
 */
export async function assignWaiter(
  req: Request,
  restaurantId: string,
  id: string,
  { waiterId }: AssignWaiterInput,
) {
  const current = await prisma.order.findFirst({
    where: { id, restaurantId },
    select: {
      status: true,
      waiterId: true,
      orderNumber: true,
      waiter: { select: { name: true } },
    },
  });
  if (!current) throw AppError.notFound('Order not found');
  if (!(ACTIVE_ORDER_STATUSES as readonly OrderStatus[]).includes(current.status)) {
    throw AppError.conflict(`Only active orders can be reassigned (this one is ${current.status})`);
  }
  let waiterName: string | null = null;
  if (waiterId) {
    const member = await prisma.restaurantMember.findFirst({
      where: {
        restaurantId,
        userId: waiterId,
        role: 'WAITER',
        isActive: true,
        user: { isActive: true },
      },
      select: { user: { select: { name: true } } },
    });
    if (!member) {
      throw new AppError(422, 'INVALID_WAITER', 'Pick an active waiter of this restaurant');
    }
    waiterName = member.user.name;
  }
  if (current.waiterId === waiterId) return getOrder(restaurantId, id);

  const order = await prisma.$transaction(async (tx) => {
    const res = await tx.order.updateMany({
      where: { id, restaurantId, status: current.status, waiterId: current.waiterId },
      data: { waiterId },
    });
    if (res.count === 0)
      throw AppError.conflict(
        'This order was just updated by someone else. Refresh and try again.',
      );
    await logActivity(
      req,
      {
        action: 'order.reassign',
        entityType: 'Order',
        entityId: id,
        restaurantId,
        meta: {
          orderNumber: current.orderNumber,
          diff: [{ field: 'waiter', from: current.waiter?.name ?? null, to: waiterName }],
        },
      },
      tx,
    );
    return tx.order.findUniqueOrThrow({ where: { id }, select: orderSelect });
  });
  const dto = toOrderDto(order);
  emitOrderUpdated({ restaurantId, order: dto });
  return dto;
}

/**
 * Kitchen item status. The first item started moves an ACCEPTED order to PREPARING;
 * when every item is READY the order becomes READY automatically.
 */
export async function updateOrderItemStatus(
  req: Request,
  restaurantId: string,
  itemId: string,
  to: OrderItemStatus,
) {
  const item = await prisma.orderItem.findFirst({
    where: { id: itemId, order: { restaurantId } },
    select: {
      status: true,
      orderId: true,
      nameSnapshot: true,
      order: { select: { status: true, sessionId: true, orderNumber: true } },
    },
  });
  if (!item) throw AppError.notFound('Order item not found');
  if (item.order.status !== 'ACCEPTED' && item.order.status !== 'PREPARING') {
    throw AppError.conflict(
      `Items can only change while the order is accepted or preparing (it is ${item.order.status})`,
    );
  }
  const from = item.status;
  if (!ORDER_ITEM_TRANSITIONS[from].includes(to)) {
    throw AppError.conflict(`An item can't go from ${from} to ${to}`, { from, to });
  }

  const orderId = item.orderId;
  const order = await prisma.$transaction(async (tx) => {
    const res = await tx.orderItem.updateMany({
      where: { id: itemId, status: from },
      data: { status: to },
    });
    if (res.count === 0)
      throw AppError.conflict('This item was just updated by someone else. Refresh and try again.');
    await tx.order.updateMany({
      where: { id: orderId, status: 'ACCEPTED' },
      data: { status: 'PREPARING' },
    });
    const notReady = await tx.orderItem.count({ where: { orderId, status: { not: 'READY' } } });
    if (notReady === 0) {
      await tx.order.updateMany({
        where: { id: orderId, status: { in: ['ACCEPTED', 'PREPARING'] } },
        data: { status: 'READY' },
      });
    }
    const updated = await tx.order.findUniqueOrThrow({
      where: { id: orderId },
      select: orderSelect,
    });
    await logActivity(
      req,
      {
        action: 'orderItem.status',
        entityType: 'OrderItem',
        entityId: itemId,
        restaurantId,
        meta: {
          orderNumber: item.order.orderNumber,
          name: item.nameSnapshot,
          diff: [{ field: 'status', from, to }],
          orderStatus: updated.status,
        },
      },
      tx,
    );
    return updated;
  });
  const dto = toOrderDto(order);
  emitOrderItemUpdated({ restaurantId, orderId, sessionId: dto.sessionId, itemId, status: to });
  if (dto.status !== item.order.status) emitOrderUpdated({ restaurantId, order: dto });
  return dto;
}

// ---------- sessions & bills ----------

/** Closes the table's open session: SERVED orders → COMPLETED, returns the bill. Refused while orders are in progress. */
export async function closeSession(
  req: Request,
  restaurantId: string,
  tableId: string,
): Promise<BillSummaryDto> {
  const table = await prisma.table.findFirst({
    where: { id: tableId, restaurantId },
    select: { id: true, label: true },
  });
  if (!table) throw AppError.notFound('Table not found');

  const { session, orders, closedAt, completedIds } = await prisma.$transaction(async (tx) => {
    await lockTableSessions(tx, tableId);
    const session = await tx.tableSession.findFirst({
      where: { restaurantId, tableId, closedAt: null },
      orderBy: { openedAt: 'desc' },
      select: { id: true, openedAt: true },
    });
    if (!session) throw AppError.conflict('This table has no open session');
    const inProgress = await tx.order.findMany({
      where: { sessionId: session.id, status: { in: ACTIVE_ORDER_STATUSES as OrderStatus[] } },
      select: { id: true, orderNumber: true, status: true },
    });
    if (inProgress.length > 0) {
      throw AppError.conflict(
        `${inProgress.length} order(s) are still in progress. Serve or cancel them first.`,
        {
          orders: inProgress,
        },
      );
    }
    const served = await tx.order.findMany({
      where: { sessionId: session.id, status: 'SERVED' },
      select: { id: true },
    });
    await tx.order.updateMany({
      where: { sessionId: session.id, status: 'SERVED' },
      data: { status: 'COMPLETED' },
    });
    const closedAt = new Date();
    await tx.tableSession.update({ where: { id: session.id }, data: { closedAt } });
    const orders = await tx.order.findMany({
      where: { sessionId: session.id },
      select: orderSelect,
      orderBy: { createdAt: 'asc' },
    });
    await logActivity(
      req,
      {
        action: 'session.close',
        entityType: 'TableSession',
        entityId: session.id,
        restaurantId,
        meta: {
          tableId,
          label: table.label,
          orders: orders.length,
          totalPaise: totalsOf(orders).totalPaise,
        },
      },
      tx,
    );
    return { session, orders, closedAt, completedIds: new Set(served.map((o) => o.id)) };
  });

  const dtos = orders.map(toOrderDto);
  for (const o of dtos) if (completedIds.has(o.id)) emitOrderUpdated({ restaurantId, order: o });
  return {
    sessionId: session.id,
    table,
    openedAt: session.openedAt.toISOString(),
    closedAt: closedAt.toISOString(),
    orders: dtos.filter((o) => o.status !== 'CANCELLED'),
    cancelledCount: dtos.filter((o) => o.status === 'CANCELLED').length,
    totals: totalsOf(orders),
  };
}

/**
 * A session the caller may follow: the table's current qrToken must match, and a closed bill stays visible
 * for 2 h. Used by order tracking and by the socket `join:session`.
 */
export async function findTrackableSession(sessionId: string, qrToken: string) {
  const s = await prisma.tableSession.findUnique({
    where: { id: sessionId },
    select: { id: true, closedAt: true, table: { select: { label: true, qrToken: true } } },
  });
  const expired = s?.closedAt && Date.now() - s.closedAt.getTime() > CLOSED_SESSION_VISIBLE_MS;
  if (!s || s.table.qrToken !== qrToken || expired)
    throw AppError.notFound('Order session not found');
  return s;
}

/** Customer order tracking. */
export async function getPublicSessionOrders(
  sessionId: string,
  qrToken: string,
): Promise<PublicSessionOrdersDto> {
  const s = await findTrackableSession(sessionId, qrToken);
  const orders = await prisma.order.findMany({
    where: { sessionId },
    select: orderSelect,
    orderBy: { createdAt: 'asc' },
  });
  return {
    sessionId: s.id,
    table: { label: s.table.label },
    isOpen: s.closedAt === null,
    orders: orders.map(toPublicOrderDto),
    totals: totalsOf(orders),
  };
}

/** "Call waiter" button: a realtime ping to the staff (no DB write). */
export async function callWaiter(qrToken: string): Promise<CallWaiterResult> {
  const { table } = await tableByToken(qrToken);
  const calledAt = new Date().toISOString();
  emitTableCalled({
    restaurantId: table.restaurantId,
    tableId: table.id,
    tableLabel: table.label,
    calledAt,
  });
  return { tableLabel: table.label, calledAt };
}

/**
 * Tells staff screens that these orders changed (the billing module completes SERVED orders when a bill is paid).
 * Call after the transaction that changed them has committed.
 */
export async function emitOrdersUpdated(restaurantId: string, orderIds: string[]): Promise<void> {
  if (orderIds.length === 0) return;
  const rows = await prisma.order.findMany({
    where: { restaurantId, id: { in: orderIds } },
    select: orderSelect,
  });
  for (const row of rows) emitOrderUpdated({ restaurantId, order: toOrderDto(row) });
}
