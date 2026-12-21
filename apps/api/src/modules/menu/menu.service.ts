import {
  dishPricingProblem,
  isInSeason,
  type ComboItemDto,
  type DishDto,
  type MenuCategoryDto,
  type PublicMenuDto,
} from '@scanzaa/shared';
import { Prisma } from '@prisma/client';
import type { Request } from 'express';
import { diffOf, logActivity } from '../../lib/activity';
import { prisma } from '../../lib/prisma';
import { isRestaurantUploadUrl } from '../../lib/uploads';
import { emitDishAvailability } from '../../sockets/events';
import { AppError } from '../../utils/AppError';
import { pageArgs, pageMeta } from '../../utils/pagination';
import { dateOnly, istDateString } from '../../utils/time';
import { runningOffers } from '../offers/offers.service';
import { publicRestaurantId } from '../restaurants/restaurants.service';
import type {
  CreateCategoryInput,
  CreateDishInput,
  ListDishesQuery,
  UpdateCategoryInput,
  UpdateDishInput,
} from './menu.schema';

// Every query below filters by restaurantId (Rule 6): an id from another restaurant is a 404.

const dishSelect = {
  id: true,
  categoryId: true,
  name: true,
  description: true,
  priceInPaise: true,
  imageUrl: true,
  isVeg: true,
  spiceLevel: true,
  isAvailable: true,
  isFeatured: true,
  prepTimeMins: true,
  sortOrder: true,
  pricing: true,
  dishType: true,
  typeTag: true,
  specialPriceInPaise: true,
  availableFrom: true,
  availableTo: true,
  topImageUrl: true,
  options: { select: { name: true, priceInPaise: true }, orderBy: { sortOrder: 'asc' } },
  comboItems: true,
} satisfies Prisma.DishSelect;

const ymdOf = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
export const toDishDto = (d: Prisma.DishGetPayload<{ select: typeof dishSelect }>): DishDto => ({
  ...d,
  availableFrom: ymdOf(d.availableFrom),
  availableTo: ymdOf(d.availableTo),
  comboItems: (d.comboItems as ComboItemDto[] | null)?.length
    ? (d.comboItems as ComboItemDto[])
    : null,
});
/** The public menu leaves out what only staff need. */
const publicDishSelect = (({ categoryId: _c, sortOrder: _s, ...rest }) => rest)(dishSelect);

type DishInput = Partial<CreateDishInput>;
const emptyDish: DishDto = {
  id: '',
  categoryId: '',
  name: '',
  description: null,
  priceInPaise: 0,
  imageUrl: null,
  isVeg: true,
  spiceLevel: 0,
  isAvailable: true,
  isFeatured: false,
  prepTimeMins: null,
  sortOrder: 0,
  pricing: 'SINGLE',
  dishType: 'STANDARD',
  typeTag: null,
  specialPriceInPaise: null,
  availableFrom: null,
  availableTo: null,
  topImageUrl: null,
  options: [],
  comboItems: null,
};
/**
 * The dish as it will be once saved (an update merges with what is there), checked as a whole; prices of option
 * dishes follow their cheapest option, so lists can say "from ₹X".
 */
function pricingData(merged: DishDto) {
  const problem = dishPricingProblem(merged);
  if (problem) throw new AppError(400, 'VALIDATION_ERROR', problem.message, { path: problem.path });
  if (merged.dishType === 'BOTH' && merged.specialPriceInPaise == null) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Enter the special price', {
      path: 'specialPriceInPaise',
    });
  }
  return merged.pricing !== 'SINGLE'
    ? { priceInPaise: Math.min(...merged.options.map((o) => o.priceInPaise)) }
    : {};
}
/** Prisma data for the Prompt 30 fields that were sent. */
function extraData(input: DishInput) {
  const date = (v: string | null | undefined) => (v ? dateOnly(v) : null);
  return {
    ...(input.pricing !== undefined ? { pricing: input.pricing } : {}),
    ...(input.dishType !== undefined ? { dishType: input.dishType } : {}),
    ...(input.typeTag !== undefined ? { typeTag: input.typeTag || null } : {}),
    ...(input.specialPriceInPaise !== undefined
      ? { specialPriceInPaise: input.specialPriceInPaise }
      : {}),
    ...(input.availableFrom !== undefined ? { availableFrom: date(input.availableFrom) } : {}),
    ...(input.availableTo !== undefined ? { availableTo: date(input.availableTo) } : {}),
    ...(input.topImageUrl !== undefined ? { topImageUrl: input.topImageUrl } : {}),
    ...(input.comboItems !== undefined
      ? {
          comboItems: input.comboItems?.length
            ? (input.comboItems as Prisma.InputJsonValue)
            : Prisma.DbNull,
        }
      : {}),
  };
}
const optionRows = (options: { name: string; priceInPaise: number }[]) =>
  options.map((o, i) => ({ name: o.name.trim(), priceInPaise: o.priceInPaise, sortOrder: i }));

function assertImage(restaurantId: string, url: string | null | undefined) {
  if (url && !isRestaurantUploadUrl(restaurantId, url)) {
    throw AppError.badRequest(
      'Upload the image first (POST /uploads/image) and use the returned URL',
    );
  }
}

/** Ids must be exactly the current set (no missing, unknown or other-restaurant ids). */
function assertSameSet(sent: string[], current: string[], what: string) {
  const cur = new Set(current);
  if (sent.length !== cur.size || sent.some((id) => !cur.has(id))) {
    throw AppError.badRequest(`Send every ${what} id exactly once, in the new order`);
  }
}

// ---------- categories ----------

async function findCategory(restaurantId: string, id: string) {
  const c = await prisma.menuCategory.findFirst({
    where: { id, restaurantId, deletedAt: null },
    select: { id: true, name: true, isActive: true, sortOrder: true },
  });
  if (!c) throw AppError.notFound('Category not found');
  return c;
}

async function assertCategoryNameFree(restaurantId: string, name: string, exceptId?: string) {
  const taken = await prisma.menuCategory.count({
    where: {
      restaurantId,
      deletedAt: null,
      name: { equals: name, mode: 'insensitive' },
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
  });
  if (taken) throw AppError.conflict('A category with this name already exists');
}

async function categoryDto(restaurantId: string, id: string): Promise<MenuCategoryDto> {
  const c = await prisma.menuCategory.findFirstOrThrow({
    where: { id, restaurantId },
    select: {
      id: true,
      name: true,
      sortOrder: true,
      isActive: true,
      _count: { select: { dishes: { where: { deletedAt: null } } } },
    },
  });
  const { _count, ...rest } = c;
  return { ...rest, dishCount: _count.dishes };
}

export async function listCategories(restaurantId: string): Promise<MenuCategoryDto[]> {
  const rows = await prisma.menuCategory.findMany({
    where: { restaurantId, deletedAt: null },
    select: {
      id: true,
      name: true,
      sortOrder: true,
      isActive: true,
      _count: { select: { dishes: { where: { deletedAt: null } } } },
    },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
  });
  return rows.map(({ _count, ...c }) => ({ ...c, dishCount: _count.dishes }));
}

export async function createCategory(
  req: Request,
  restaurantId: string,
  input: CreateCategoryInput,
) {
  await assertCategoryNameFree(restaurantId, input.name);
  const last = await prisma.menuCategory.aggregate({
    where: { restaurantId, deletedAt: null },
    _max: { sortOrder: true },
  });
  const id = await prisma.$transaction(async (tx) => {
    const c = await tx.menuCategory.create({
      data: {
        restaurantId,
        name: input.name,
        isActive: input.isActive ?? true,
        sortOrder: (last._max.sortOrder ?? -1) + 1,
      },
      select: { id: true },
    });
    await logActivity(
      req,
      {
        action: 'category.create',
        entityType: 'MenuCategory',
        entityId: c.id,
        restaurantId,
        meta: { name: input.name },
      },
      tx,
    );
    return c.id;
  });
  return categoryDto(restaurantId, id);
}

export async function updateCategory(
  req: Request,
  restaurantId: string,
  id: string,
  input: UpdateCategoryInput,
) {
  const before = await findCategory(restaurantId, id);
  if (input.name !== undefined) await assertCategoryNameFree(restaurantId, input.name, id);
  await prisma.$transaction(async (tx) => {
    await tx.menuCategory.update({ where: { id }, data: input });
    await logActivity(
      req,
      {
        action: 'category.update',
        entityType: 'MenuCategory',
        entityId: id,
        restaurantId,
        meta: { name: before.name, diff: diffOf(before, input) },
      },
      tx,
    );
  });
  return categoryDto(restaurantId, id);
}

/** Soft delete. Refused while the category still has dishes (move or delete them first). */
export async function deleteCategory(req: Request, restaurantId: string, id: string) {
  const c = await findCategory(restaurantId, id);
  const dishCount = await prisma.dish.count({
    where: { restaurantId, categoryId: id, deletedAt: null },
  });
  if (dishCount > 0) {
    throw AppError.conflict(`Move or delete the ${dishCount} dish(es) in "${c.name}" first`, {
      dishCount,
    });
  }
  await prisma.$transaction(async (tx) => {
    await tx.menuCategory.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
    });
    await logActivity(
      req,
      {
        action: 'category.delete',
        entityType: 'MenuCategory',
        entityId: id,
        restaurantId,
        meta: { name: c.name },
      },
      tx,
    );
  });
  return { id, deleted: true };
}

/** "Dosa, Idli" → "Idli, Dosa": a new order, recorded by name. */
function orderDiff(current: { id: string; name: string }[], ids: string[]) {
  const names = new Map(current.map((c) => [c.id, c.name]));
  return [
    { field: 'order', from: current.map((c) => c.name), to: ids.map((id) => names.get(id) ?? id) },
  ];
}

export async function reorderCategories(req: Request, restaurantId: string, ids: string[]) {
  const current = await prisma.menuCategory.findMany({
    where: { restaurantId, deletedAt: null },
    orderBy: { sortOrder: 'asc' },
    select: { id: true, name: true },
  });
  assertSameSet(
    ids,
    current.map((c) => c.id),
    'category',
  );
  await prisma.$transaction(async (tx) => {
    // One statement instead of one UPDATE per row (each round trip costs ~100 ms to Neon).
    await tx.$executeRaw`
      UPDATE "MenuCategory" AS c SET "sortOrder" = v.ord - 1
      FROM unnest(${ids}::text[]) WITH ORDINALITY AS v(id, ord)
      WHERE c.id = v.id AND c."restaurantId" = ${restaurantId}`;
    await logActivity(
      req,
      {
        action: 'category.reorder',
        entityType: 'Restaurant',
        entityId: restaurantId,
        restaurantId,
        meta: { diff: orderDiff(current, ids) },
      },
      tx,
    );
  });
  return listCategories(restaurantId);
}

// ---------- dishes ----------

async function findDish(restaurantId: string, id: string) {
  const d = await prisma.dish.findFirst({
    where: { id, restaurantId, deletedAt: null },
    select: dishSelect,
  });
  if (!d) throw AppError.notFound('Dish not found');
  return d;
}

async function nextDishSortOrder(restaurantId: string, categoryId: string) {
  const last = await prisma.dish.aggregate({
    where: { restaurantId, categoryId, deletedAt: null },
    _max: { sortOrder: true },
  });
  return (last._max.sortOrder ?? -1) + 1;
}

export async function listDishes(restaurantId: string, query: ListDishesQuery) {
  const where: Prisma.DishWhereInput = {
    restaurantId,
    deletedAt: null,
    category: { deletedAt: null },
    ...(query.categoryId ? { categoryId: query.categoryId } : {}),
    ...(query.isAvailable !== undefined ? { isAvailable: query.isAvailable } : {}),
    ...(query.isVeg !== undefined ? { isVeg: query.isVeg } : {}),
    ...(query.search ? { name: { contains: query.search, mode: 'insensitive' } } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.dish.findMany({
      where,
      select: dishSelect,
      orderBy: [{ category: { sortOrder: 'asc' } }, { sortOrder: 'asc' }, { name: 'asc' }],
      ...pageArgs(query),
    }),
    prisma.dish.count({ where }),
  ]);
  return { items: rows.map(toDishDto), meta: pageMeta(query, total) };
}

export async function createDish(req: Request, restaurantId: string, input: CreateDishInput) {
  await findCategory(restaurantId, input.categoryId);
  assertImage(restaurantId, input.imageUrl);
  assertImage(restaurantId, input.topImageUrl);
  const priced = pricingData({
    ...emptyDish,
    ...input,
    typeTag: input.typeTag ?? null,
    specialPriceInPaise: input.specialPriceInPaise ?? null,
    availableFrom: input.availableFrom ?? null,
    availableTo: input.availableTo ?? null,
    topImageUrl: input.topImageUrl ?? null,
    options: input.options,
  });
  const sortOrder = await nextDishSortOrder(restaurantId, input.categoryId);
  const dish = await prisma.$transaction(async (tx) => {
    const d = await tx.dish.create({
      data: {
        restaurantId,
        categoryId: input.categoryId,
        name: input.name,
        description: input.description ?? null,
        priceInPaise: input.priceInPaise,
        imageUrl: input.imageUrl ?? null,
        isVeg: input.isVeg,
        spiceLevel: input.spiceLevel,
        isAvailable: input.isAvailable,
        isFeatured: input.isFeatured,
        prepTimeMins: input.prepTimeMins ?? null,
        sortOrder,
        ...extraData(input),
        ...priced,
        options: { create: optionRows(input.options) },
      },
      select: dishSelect,
    });
    await logActivity(
      req,
      {
        action: 'dish.create',
        entityType: 'Dish',
        entityId: d.id,
        restaurantId,
        meta: {
          name: d.name,
          priceInPaise: d.priceInPaise,
          categoryId: d.categoryId,
          pricing: d.pricing,
          dishType: d.dishType,
          options: d.options,
        },
      },
      tx,
    );
    return d;
  });
  return toDishDto(dish);
}

export async function updateDish(
  req: Request,
  restaurantId: string,
  id: string,
  input: UpdateDishInput,
) {
  const before = await findDish(restaurantId, id);
  const moving = input.categoryId !== undefined && input.categoryId !== before.categoryId;
  const category = moving
    ? await Promise.all([
        prisma.menuCategory.findUnique({
          where: { id: before.categoryId },
          select: { name: true },
        }),
        findCategory(restaurantId, input.categoryId!),
      ])
    : null;
  assertImage(restaurantId, input.imageUrl);
  assertImage(restaurantId, input.topImageUrl);
  const old = toDishDto(before);
  // Back to a single price: the options go.
  const options = input.pricing === 'SINGLE' ? [] : (input.options ?? old.options);
  const priced = pricingData({ ...old, ...input, options } as DishDto);
  const sortOrder = moving ? await nextDishSortOrder(restaurantId, input.categoryId!) : undefined;

  const changedBefore = Object.fromEntries(
    Object.keys(input).map((k) => [k, before[k as keyof typeof before]]),
  );
  const dish = await prisma.$transaction(async (tx) => {
    const {
      options: _o,
      pricing: _p,
      dishType: _t,
      typeTag: _g,
      specialPriceInPaise: _s,
      availableFrom: _f,
      availableTo: _u,
      topImageUrl: _i,
      comboItems: _k,
      ...plain
    } = input;
    if (input.options !== undefined || input.pricing === 'SINGLE') {
      await tx.dishOption.deleteMany({ where: { dishId: id } });
      if (options.length) {
        await tx.dishOption.createMany({
          data: optionRows(options).map((o) => ({ ...o, dishId: id })),
        });
      }
    }
    const d = await tx.dish.update({
      where: { id },
      data: {
        ...plain,
        ...extraData(input),
        ...priced,
        ...(sortOrder !== undefined ? { sortOrder } : {}),
      },
      select: dishSelect,
    });
    await logActivity(
      req,
      {
        action: 'dish.update',
        entityType: 'Dish',
        entityId: id,
        restaurantId,
        meta: {
          name: before.name,
          diff: diffOf(
            { ...old, category: category?.[0]?.name },
            { ...input, categoryId: undefined, category: category?.[1].name },
          ),
          before: changedBefore,
        },
      },
      tx,
    );
    return d;
  });
  if (input.isAvailable !== undefined && input.isAvailable !== before.isAvailable) {
    emitDishAvailability({ restaurantId, dishId: id, isAvailable: input.isAvailable });
  }
  return toDishDto(dish);
}

/** Soft delete: the dish disappears from menus but stays valid on old orders. */
export async function deleteDish(req: Request, restaurantId: string, id: string) {
  const d = await findDish(restaurantId, id);
  await prisma.$transaction(async (tx) => {
    await tx.dish.update({ where: { id }, data: { deletedAt: new Date() } });
    await logActivity(
      req,
      {
        action: 'dish.delete',
        entityType: 'Dish',
        entityId: id,
        restaurantId,
        meta: { name: d.name },
      },
      tx,
    );
  });
  return { id, deleted: true };
}

/** Sold-out toggle (CHEF allowed too). */
export async function setDishAvailability(
  req: Request,
  restaurantId: string,
  id: string,
  isAvailable: boolean,
) {
  const before = await findDish(restaurantId, id);
  if (before.isAvailable === isAvailable) return toDishDto(before);
  const dish = await prisma.$transaction(async (tx) => {
    const d = await tx.dish.update({ where: { id }, data: { isAvailable }, select: dishSelect });
    await logActivity(
      req,
      {
        action: 'dish.availability',
        entityType: 'Dish',
        entityId: id,
        restaurantId,
        meta: {
          name: d.name,
          diff: [{ field: 'isAvailable', from: before.isAvailable, to: isAvailable }],
        },
      },
      tx,
    );
    return d;
  });
  emitDishAvailability({ restaurantId, dishId: id, isAvailable });
  return toDishDto(dish);
}

export async function reorderDishes(
  req: Request,
  restaurantId: string,
  categoryId: string,
  ids: string[],
) {
  const category = await findCategory(restaurantId, categoryId);
  const current = await prisma.dish.findMany({
    where: { restaurantId, categoryId, deletedAt: null },
    orderBy: { sortOrder: 'asc' },
    select: { id: true, name: true },
  });
  assertSameSet(
    ids,
    current.map((d) => d.id),
    'dish',
  );
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`
      UPDATE "Dish" AS d SET "sortOrder" = v.ord - 1
      FROM unnest(${ids}::text[]) WITH ORDINALITY AS v(id, ord)
      WHERE d.id = v.id AND d."restaurantId" = ${restaurantId} AND d."categoryId" = ${categoryId}`;
    await logActivity(
      req,
      {
        action: 'dish.reorder',
        entityType: 'MenuCategory',
        entityId: categoryId,
        restaurantId,
        meta: { name: category.name, diff: orderDiff(current, ids) },
      },
      tx,
    );
  });
  const rows = await prisma.dish.findMany({
    where: { restaurantId, categoryId, deletedAt: null },
    select: dishSelect,
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
  });
  return rows.map(toDishDto);
}

// ---------- public ----------

/** Active categories (with at least one dish), dishes sorted; sold-out dishes included with isAvailable=false. */
export async function getPublicMenu(slug: string): Promise<PublicMenuDto> {
  const restaurantId = await publicRestaurantId(slug);
  const categories = await prisma.menuCategory.findMany({
    where: { restaurantId, isActive: true, deletedAt: null },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    select: {
      id: true,
      name: true,
      dishes: {
        where: { deletedAt: null },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        select: publicDishSelect,
      },
    },
  });
  // Special / seasonal dishes outside their dates are not offered.
  const today = istDateString();
  return {
    offers: await runningOffers(restaurantId),
    categories: categories
      .map((c) => ({
        id: c.id,
        name: c.name,
        dishes: c.dishes
          .map((d) => {
            const {
              categoryId: _c,
              sortOrder: _s,
              ...rest
            } = toDishDto({
              ...d,
              categoryId: '',
              sortOrder: 0,
            });
            return rest;
          })
          .filter((d) => isInSeason(d, today)),
      }))
      .filter((c) => c.dishes.length > 0),
  };
}
