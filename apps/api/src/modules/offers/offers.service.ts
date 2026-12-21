import {
  MAX_OFFERS,
  offerLabel,
  offerProblem,
  type CreateOfferInput,
  type OfferDto,
  type OfferRule,
  type UpdateOfferInput,
} from '@scanzaa/shared';
import type { Prisma } from '@prisma/client';
import type { Request } from 'express';
import { diffOf, logActivity } from '../../lib/activity';
import { prisma } from '../../lib/prisma';
import { AppError } from '../../utils/AppError';
import { dateOnly, istDateString } from '../../utils/time';

/** Offers (SCANZAA.md Prompt 31): configured here, applied by orders (lines) and bills (whole-bill discount). */

type Db = Prisma.TransactionClient | typeof prisma;
type Row = Prisma.OfferGetPayload<object>;
const ymd = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

function toRule(o: Row): OfferRule & { isActive: boolean } {
  return {
    id: o.id,
    name: o.name,
    kind: o.kind,
    isActive: o.isActive,
    percent: o.percent,
    amountPaise: o.amountPaise,
    dishIds: o.dishIds,
    categoryIds: o.categoryIds,
    buyQty: o.buyQty,
    getQty: o.getQty,
    minOrderPaise: o.minOrderPaise,
    maxDiscountPaise: o.maxDiscountPaise,
    startsOn: ymd(o.startsOn),
    endsOn: ymd(o.endsOn),
    days: o.days,
    startTime: o.startTime,
    endTime: o.endTime,
  };
}
const toDto = (o: Row): OfferDto => ({
  ...toRule(o),
  createdAt: o.createdAt.toISOString(),
  updatedAt: o.updatedAt.toISOString(),
});

/**
 * Offers that can apply now or later today: not paused, not ended. Engine functions check the day and the hour.
 * Used when pricing orders and bills, and sent with the menus so screens can show the same prices.
 */
export async function runningOffers(restaurantId: string, db: Db = prisma): Promise<OfferRule[]> {
  const today = dateOnly(istDateString());
  const rows = await db.offer.findMany({
    where: { restaurantId, isActive: true, OR: [{ endsOn: null }, { endsOn: { gte: today } }] },
    orderBy: { createdAt: 'asc' },
  });
  return rows.map((r) => {
    const { isActive: _a, ...rule } = toRule(r);
    return rule;
  });
}

export async function listOffers(restaurantId: string): Promise<OfferDto[]> {
  const rows = await prisma.offer.findMany({
    where: { restaurantId },
    orderBy: { createdAt: 'desc' },
  });
  return rows.map(toDto);
}

async function findOffer(restaurantId: string, id: string) {
  const o = await prisma.offer.findFirst({ where: { id, restaurantId } });
  if (!o) throw AppError.notFound('Offer not found');
  return o;
}

/** Dishes and categories must be this restaurant's (and not deleted). */
async function assertTargets(restaurantId: string, dishIds: string[], categoryIds: string[]) {
  const [dishes, cats] = await Promise.all([
    dishIds.length
      ? prisma.dish.count({ where: { id: { in: dishIds }, restaurantId, deletedAt: null } })
      : 0,
    categoryIds.length
      ? prisma.menuCategory.count({
          where: { id: { in: categoryIds }, restaurantId, deletedAt: null },
        })
      : 0,
  ]);
  if (dishes !== new Set(dishIds).size || cats !== new Set(categoryIds).size) {
    throw AppError.badRequest('Pick dishes and categories from this menu');
  }
}

/** Fields of the kind that don't apply are cleared, so an edited offer never keeps stale rules. */
function tidy(o: OfferRule) {
  const lines = o.kind !== 'ORDER_DISCOUNT';
  return {
    name: o.name,
    kind: o.kind,
    percent: o.kind === 'BUY_X_GET_Y' ? null : o.percent,
    amountPaise: o.kind === 'BUY_X_GET_Y' ? null : o.amountPaise,
    dishIds: lines ? [...new Set(o.dishIds)] : [],
    categoryIds: lines ? [...new Set(o.categoryIds)] : [],
    buyQty: o.kind === 'BUY_X_GET_Y' ? o.buyQty : null,
    getQty: o.kind === 'BUY_X_GET_Y' ? o.getQty : null,
    minOrderPaise: o.kind === 'ORDER_DISCOUNT' ? o.minOrderPaise : null,
    maxDiscountPaise: o.kind === 'ORDER_DISCOUNT' ? o.maxDiscountPaise : null,
    startsOn: o.startsOn ? dateOnly(o.startsOn) : null,
    endsOn: o.endsOn ? dateOnly(o.endsOn) : null,
    days: [...new Set(o.days)].sort(),
    startTime: o.startTime,
    endTime: o.endTime,
  };
}

function check(o: OfferRule) {
  const p = offerProblem(o);
  if (p) throw new AppError(400, 'VALIDATION_ERROR', p.message, { path: p.path });
}

export async function createOffer(
  req: Request,
  restaurantId: string,
  input: CreateOfferInput,
): Promise<OfferDto> {
  const rule: OfferRule = { ...input, id: '' };
  check(rule);
  await assertTargets(restaurantId, input.dishIds, input.categoryIds);
  if ((await prisma.offer.count({ where: { restaurantId } })) >= MAX_OFFERS) {
    throw AppError.conflict(`A restaurant can keep up to ${MAX_OFFERS} offers. Delete old ones.`);
  }
  const row = await prisma.$transaction(async (tx) => {
    const o = await tx.offer.create({
      data: { restaurantId, isActive: input.isActive, ...tidy(rule) },
    });
    await logActivity(
      req,
      {
        action: 'offer.create',
        entityType: 'Offer',
        entityId: o.id,
        restaurantId,
        meta: { name: o.name, kind: o.kind, rule: offerLabel(toRule(o)) },
      },
      tx,
    );
    return o;
  });
  return toDto(row);
}

export async function updateOffer(
  req: Request,
  restaurantId: string,
  id: string,
  input: UpdateOfferInput,
): Promise<OfferDto> {
  const before = await findOffer(restaurantId, id);
  const old = toRule(before);
  const next = { ...old, ...input } as OfferRule & { isActive: boolean };
  check(next);
  if (input.dishIds || input.categoryIds) {
    await assertTargets(restaurantId, next.dishIds, next.categoryIds);
  }
  const row = await prisma.$transaction(async (tx) => {
    const o = await tx.offer.update({
      where: { id },
      data: { isActive: next.isActive, ...tidy(next) },
    });
    const after = toRule(o);
    await logActivity(
      req,
      {
        action:
          input.isActive !== undefined && Object.keys(input).length === 1
            ? input.isActive
              ? 'offer.resume'
              : 'offer.pause'
            : 'offer.update',
        entityType: 'Offer',
        entityId: id,
        restaurantId,
        meta: { name: before.name, diff: diffOf(old, after) },
      },
      tx,
    );
    return o;
  });
  return toDto(row);
}

export async function deleteOffer(req: Request, restaurantId: string, id: string) {
  const before = await findOffer(restaurantId, id);
  await prisma.$transaction(async (tx) => {
    await tx.offer.delete({ where: { id } });
    await logActivity(
      req,
      {
        action: 'offer.delete',
        entityType: 'Offer',
        entityId: id,
        restaurantId,
        meta: { name: before.name, kind: before.kind, rule: offerLabel(toRule(before)) },
      },
      tx,
    );
  });
  return { id };
}
