import {
  tableLabelSchema,
  type BulkCreateTablesResult,
  type PublicTableDto,
  type TableDto,
} from '@scanzaa/shared';
import type { Prisma } from '@prisma/client';
import type { Request } from 'express';
import { nanoid } from 'nanoid';
import { logActivity } from '../../lib/activity';
import { prisma } from '../../lib/prisma';
import { qrPng, qrSheetPdf, qrSvg } from '../../lib/qr';
import { tenantSiteUrl } from '../../lib/tenantUrl';
import { AppError } from '../../utils/AppError';
import { getPublicRestaurant } from '../restaurants/restaurants.service';
import type {
  BulkCreateTablesInput,
  CreateTableInput,
  ListTablesQuery,
  UpdateTableInput,
} from './tables.schema';

// Every query filters by restaurantId (Rule 6): a table id from another restaurant is a 404.

export const newQrToken = () => nanoid(12);
export const tableQrUrl = (slug: string, qrToken: string) => `${tenantSiteUrl(slug)}/t/${qrToken}`;

/** Natural order: T2 before T10, case-insensitive. */
const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

const tableSelect = {
  id: true,
  label: true,
  seats: true,
  isActive: true,
  qrToken: true,
  sessions: {
    where: { closedAt: null },
    orderBy: { openedAt: 'desc' },
    take: 1,
    select: { id: true, openedAt: true },
  },
} satisfies Prisma.TableSelect;
type TableRow = Prisma.TableGetPayload<{ select: typeof tableSelect }>;

function toDto(t: TableRow, slug: string): TableDto {
  const open = t.sessions[0];
  return {
    id: t.id,
    label: t.label,
    seats: t.seats,
    isActive: t.isActive,
    qrToken: t.qrToken,
    qrUrl: tableQrUrl(slug, t.qrToken),
    openSession: open ? { id: open.id, openedAt: open.openedAt.toISOString() } : null,
  };
}

async function restaurantInfo(restaurantId: string) {
  const r = await prisma.restaurant.findFirst({
    where: { id: restaurantId, deletedAt: null },
    select: { slug: true, name: true, logoUrl: true },
  });
  if (!r) throw AppError.notFound('Restaurant not found');
  return r;
}

async function findTable(restaurantId: string, id: string) {
  const t = await prisma.table.findFirst({ where: { id, restaurantId }, select: tableSelect });
  if (!t) throw AppError.notFound('Table not found');
  return t;
}

async function assertLabelFree(restaurantId: string, label: string, exceptId?: string) {
  const taken = await prisma.table.count({
    where: {
      restaurantId,
      label: { equals: label, mode: 'insensitive' },
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
  });
  if (taken) throw AppError.conflict(`A table called "${label}" already exists`);
}

export async function listTables(restaurantId: string, query: ListTablesQuery) {
  const { slug } = await restaurantInfo(restaurantId);
  const rows = await prisma.table.findMany({
    where: {
      restaurantId,
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
      ...(query.search ? { label: { contains: query.search, mode: 'insensitive' } } : {}),
    },
    select: tableSelect,
  });
  // Natural sort can't be done in SQL without collation setup; restaurants have tens of tables, not thousands.
  rows.sort((a, b) => collator.compare(a.label, b.label));
  const start = (query.page - 1) * query.limit;
  return {
    items: rows.slice(start, start + query.limit).map((t) => toDto(t, slug)),
    meta: {
      page: query.page,
      limit: query.limit,
      total: rows.length,
      totalPages: Math.max(1, Math.ceil(rows.length / query.limit)),
    },
  };
}

export async function createTable(req: Request, restaurantId: string, input: CreateTableInput) {
  const { slug } = await restaurantInfo(restaurantId);
  await assertLabelFree(restaurantId, input.label);
  const table = await prisma.$transaction(async (tx) => {
    const t = await tx.table.create({
      data: {
        restaurantId,
        label: input.label,
        seats: input.seats,
        isActive: input.isActive,
        qrToken: newQrToken(),
      },
      select: tableSelect,
    });
    await logActivity(
      req,
      {
        action: 'table.create',
        entityType: 'Table',
        entityId: t.id,
        restaurantId,
        meta: { label: t.label },
      },
      tx,
    );
    return t;
  });
  return toDto(table, slug);
}

/** {prefix, from, to} → prefix+n for each n; labels that already exist (any case) are skipped. */
export async function bulkCreateTables(
  req: Request,
  restaurantId: string,
  input: BulkCreateTablesInput,
): Promise<BulkCreateTablesResult> {
  const { slug } = await restaurantInfo(restaurantId);
  const labels: string[] = [];
  for (let n = input.from; n <= input.to; n++) {
    const parsed = tableLabelSchema.safeParse(`${input.prefix}${n}`);
    if (!parsed.success)
      throw AppError.badRequest(`"${input.prefix}${n}" is not a valid table label`);
    labels.push(parsed.data);
  }
  const existing = await prisma.table.findMany({
    where: { restaurantId },
    select: { label: true },
  });
  const taken = new Set(existing.map((t) => t.label.toLowerCase()));
  const skipped = labels.filter((l) => taken.has(l.toLowerCase()));
  const toCreate = labels.filter((l) => !taken.has(l.toLowerCase()));

  const created = await prisma.$transaction(async (tx) => {
    if (toCreate.length === 0) return [];
    const rows = await tx.table.createManyAndReturn({
      data: toCreate.map((label) => ({
        restaurantId,
        label,
        seats: input.seats,
        qrToken: newQrToken(),
      })),
      select: { id: true },
    });
    await logActivity(
      req,
      {
        action: 'table.bulkCreate',
        entityType: 'Restaurant',
        entityId: restaurantId,
        restaurantId,
        meta: { count: rows.length, labels: toCreate, skipped },
      },
      tx,
    );
    return tx.table.findMany({ where: { id: { in: rows.map((r) => r.id) } }, select: tableSelect });
  });
  created.sort((a, b) => collator.compare(a.label, b.label));
  return { created: created.map((t) => toDto(t, slug)), skipped };
}

export async function updateTable(
  req: Request,
  restaurantId: string,
  id: string,
  input: UpdateTableInput,
) {
  const { slug } = await restaurantInfo(restaurantId);
  const before = await findTable(restaurantId, id);
  if (input.label !== undefined) await assertLabelFree(restaurantId, input.label, id);
  const table = await prisma.$transaction(async (tx) => {
    const t = await tx.table.update({ where: { id }, data: input, select: tableSelect });
    await logActivity(
      req,
      {
        action: 'table.update',
        entityType: 'Table',
        entityId: id,
        restaurantId,
        meta: {
          changes: input,
          before: { label: before.label, seats: before.seats, isActive: before.isActive },
        },
      },
      tx,
    );
    return t;
  });
  return toDto(table, slug);
}

/** Hard delete only for tables that were never used; a table with order history must be disabled instead. */
export async function deleteTable(req: Request, restaurantId: string, id: string) {
  const t = await findTable(restaurantId, id);
  const sessions = await prisma.tableSession.count({ where: { restaurantId, tableId: id } });
  if (sessions > 0) {
    throw AppError.conflict('This table has order history. Disable it instead of deleting it.', {
      sessions,
    });
  }
  await prisma.$transaction(async (tx) => {
    await tx.table.delete({ where: { id } });
    await logActivity(
      req,
      {
        action: 'table.delete',
        entityType: 'Table',
        entityId: id,
        restaurantId,
        meta: { label: t.label },
      },
      tx,
    );
  });
  return { id, deleted: true };
}

/** New token: printed copies of the old QR stop working at once. */
export async function regenerateQr(req: Request, restaurantId: string, id: string) {
  const { slug } = await restaurantInfo(restaurantId);
  const t = await findTable(restaurantId, id);
  const table = await prisma.$transaction(async (tx) => {
    const updated = await tx.table.update({
      where: { id },
      data: { qrToken: newQrToken() },
      select: tableSelect,
    });
    await logActivity(
      req,
      {
        action: 'table.regenerateQr',
        entityType: 'Table',
        entityId: id,
        restaurantId,
        meta: { label: t.label },
      },
      tx,
    );
    return updated;
  });
  return toDto(table, slug);
}

/** QR image for one table. */
export async function tableQr(restaurantId: string, id: string, format: 'png' | 'svg') {
  const { slug } = await restaurantInfo(restaurantId);
  const t = await findTable(restaurantId, id);
  const url = tableQrUrl(slug, t.qrToken);
  const fileName = `${slug}-${t.label.replace(/[^A-Za-z0-9_-]+/g, '-')}.${format}`;
  return { fileName, body: format === 'png' ? await qrPng(url) : await qrSvg(url) };
}

/** Print sheet for every active table (or the given ids), in natural label order. */
export async function qrSheet(restaurantId: string, ids?: string[]) {
  const r = await restaurantInfo(restaurantId);
  const tables = await prisma.table.findMany({
    where: { restaurantId, ...(ids ? { id: { in: ids } } : { isActive: true }) },
    select: { label: true, qrToken: true },
  });
  if (ids && tables.length !== new Set(ids).size) throw AppError.notFound('Table not found');
  tables.sort((a, b) => collator.compare(a.label, b.label));
  const pdf = await qrSheetPdf({
    restaurantId,
    restaurantName: r.name,
    logoUrl: r.logoUrl,
    cards: tables.map((t) => ({ label: t.label, url: tableQrUrl(r.slug, t.qrToken) })),
  });
  return { fileName: `${r.slug}-table-qr-codes.pdf`, body: pdf };
}

// ---------- sessions ----------

/**
 * Per-table transaction lock. Everything that opens, uses or closes a table's session takes it first
 * (then, for orders, the order-number lock) so two scans share one session and an order can't land in a
 * session that is being closed.
 */
export async function lockTableSessions(tx: Prisma.TransactionClient, tableId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`table-session:${tableId}`}))`;
}

/** Inside a transaction: the open session id, creating one if needed (takes the table lock). */
export async function openSessionTx(
  tx: Prisma.TransactionClient,
  restaurantId: string,
  tableId: string,
) {
  await lockTableSessions(tx, tableId);
  const open = await tx.tableSession.findFirst({
    where: { restaurantId, tableId, closedAt: null },
    select: { id: true },
    orderBy: { openedAt: 'desc' },
  });
  if (open) return open.id;
  return (await tx.tableSession.create({ data: { restaurantId, tableId }, select: { id: true } }))
    .id;
}

/** Returns the table's open session, creating one if none is open (fast path without the lock). */
export async function ensureOpenSession(restaurantId: string, tableId: string): Promise<string> {
  const open = await prisma.tableSession.findFirst({
    where: { restaurantId, tableId, closedAt: null },
    select: { id: true },
    orderBy: { openedAt: 'desc' },
  });
  if (open) return open.id;
  return prisma.$transaction((tx) => openSessionTx(tx, restaurantId, tableId));
}

// ---------- public ----------

/**
 * What the tenant site needs after a scan. Unknown/regenerated token → 404 NOT_FOUND; restaurant rules as
 * GET /public/restaurants/:slug; disabled table → 404 TABLE_UNAVAILABLE. Opens a session unless QR ordering is off
 * (there the QR is a view-only menu, so a scan must not mark the table occupied).
 */
export async function scanTable(qrToken: string): Promise<PublicTableDto> {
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
  const restaurant = await getPublicRestaurant(t.restaurant.slug);
  if (!t.isActive) {
    throw new AppError(
      404,
      'TABLE_UNAVAILABLE',
      'This table is not taking orders right now. Please ask the staff.',
    );
  }

  // QR ordering off: never open a session from a scan (staff open it when they take the order).
  const openSessionId = !restaurant.qrOrdering
    ? ((
        await prisma.tableSession.findFirst({
          where: { restaurantId: t.restaurantId, tableId: t.id, closedAt: null },
          select: { id: true },
        })
      )?.id ?? null)
    : await ensureOpenSession(t.restaurantId, t.id);

  return {
    restaurant,
    table: { id: t.id, label: t.label },
    openSessionId,
  };
}
