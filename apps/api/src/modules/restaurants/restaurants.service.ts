import {
  hasAnyOrderingChannel,
  checkThemeContrast,
  slugProblem,
  type CreateRestaurantResult,
  type PlatformRole,
  type PublicRestaurantDto,
  type StaffSiteDto,
  type RestaurantDetailDto,
  type RestaurantSummaryDto,
  type SlugCheckResult,
  type ThemeUpdateResult,
} from '@scanzaa/shared';
import type { Prisma, RestaurantStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';
import type { Request } from 'express';
import { BCRYPT_COST } from '../../config/auth';
import { diffOf, logActivity } from '../../lib/activity';
import { generateTempPassword } from '../../lib/password';
import { prisma } from '../../lib/prisma';
import { tenantSiteUrl } from '../../lib/tenantUrl';
import type { AuthContext } from '../../types/express';
import { AppError } from '../../utils/AppError';
import { pageArgs, pageMeta } from '../../utils/pagination';
import { createStaff } from '../staff/staff.service';
import type {
  CreateRestaurantInput,
  DeleteRestaurantQuery,
  ListRestaurantsQuery,
  TenantTheme,
  UpdateRestaurantInput,
  UpdateRestaurantStatusInput,
} from './restaurants.schema';

const PLATFORM_ADMINS: readonly PlatformRole[] = ['SUPER_ADMIN', 'ADMIN'];
const isPlatformAdmin = (auth: AuthContext) =>
  auth.platformRole !== null && PLATFORM_ADMINS.includes(auth.platformRole);

const restaurantSelect = {
  id: true,
  name: true,
  slug: true,
  status: true,
  qrOrdering: true,
  waiterOrdering: true,
  kioskOrdering: true,
  address: true,
  phone: true,
  logoUrl: true,
  currency: true,
  taxPercent: true,
  theme: true,
  leadId: true,
  createdById: true,
  createdAt: true,
  updatedAt: true,
  billing: {
    select: { complianceStatus: true, gstin: true, fssaiNumber: true, pricesIncludeTax: true },
  },
  _count: {
    select: {
      tables: true,
      dishes: { where: { deletedAt: null } },
      members: { where: { isActive: true } },
    },
  },
} satisfies Prisma.RestaurantSelect;

type RestaurantRow = Prisma.RestaurantGetPayload<{ select: typeof restaurantSelect }>;

function toSummary(r: RestaurantRow): RestaurantSummaryDto {
  return {
    id: r.id,
    name: r.name,
    slug: r.slug,
    status: r.status,
    qrOrdering: r.qrOrdering,
    waiterOrdering: r.waiterOrdering,
    kioskOrdering: r.kioskOrdering,
    address: r.address,
    phone: r.phone,
    logoUrl: r.logoUrl,
    currency: r.currency,
    taxPercent: r.taxPercent,
    pricesIncludeTax: r.billing?.pricesIncludeTax ?? false,
    siteUrl: tenantSiteUrl(r.slug),
    compliance:
      r.billing && (r.billing.gstin || r.billing.fssaiNumber)
        ? {
            status: r.billing.complianceStatus,
            hasGstin: !!r.billing.gstin,
            hasFssai: !!r.billing.fssaiNumber,
          }
        : null,
    counts: { tables: r._count.tables, dishes: r._count.dishes, staff: r._count.members },
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

function toDetail(r: RestaurantRow): RestaurantDetailDto {
  return {
    ...toSummary(r),
    theme: r.theme as TenantTheme,
    leadId: r.leadId,
    createdById: r.createdById,
  };
}

type Db = Prisma.TransactionClient | typeof prisma;

/** Non-deleted restaurant by id, or 404. */
async function findRestaurant(id: string, db: Db = prisma) {
  const r = await db.restaurant.findFirst({
    where: { id, deletedAt: null },
    select: restaurantSelect,
  });
  if (!r) throw AppError.notFound('Restaurant not found');
  return r;
}

// ---------- slug ----------

/** Format, reserved list, then database (soft-deleted restaurants still hold their slug). */
export async function checkSlug(
  slug: string,
  excludeRestaurantId?: string,
): Promise<SlugCheckResult> {
  const problem = slugProblem(slug);
  if (problem) return { slug, available: false, reason: problem, siteUrl: null };
  const taken = await prisma.restaurant.count({
    where: { slug, ...(excludeRestaurantId ? { id: { not: excludeRestaurantId } } : {}) },
  });
  return taken
    ? { slug, available: false, reason: 'taken', siteUrl: null }
    : { slug, available: true, reason: null, siteUrl: tenantSiteUrl(slug) };
}

async function assertSlugAvailable(slug: string, excludeRestaurantId?: string) {
  const result = await checkSlug(slug, excludeRestaurantId);
  if (!result.available) {
    throw result.reason === 'taken'
      ? AppError.conflict('This web address is already taken', { field: 'slug' })
      : AppError.badRequest('This web address cannot be used', {
          field: 'slug',
          reason: result.reason,
        });
  }
}

// ---------- list / get ----------

/** Platform filter on GSTIN / FSSAI verification (Prompt 23). MISSING = no number entered yet. */
function complianceWhere(c: ListRestaurantsQuery['compliance']): Prisma.RestaurantWhereInput {
  if (!c) return {};
  const hasNumber: Prisma.RestaurantBillingWhereInput = {
    OR: [{ gstin: { not: null } }, { fssaiNumber: { not: null } }],
  };
  if (c === 'MISSING') {
    return { OR: [{ billing: null }, { billing: { gstin: null, fssaiNumber: null } }] };
  }
  return { billing: { complianceStatus: c, ...hasNumber } };
}

export async function listRestaurants(auth: AuthContext, query: ListRestaurantsQuery) {
  const where: Prisma.RestaurantWhereInput = {
    deletedAt: null,
    // Sales executives see the restaurants that came from their own leads.
    ...(auth.platformRole === 'SALES_EXECUTIVE' ? { lead: { assignedToId: auth.userId } } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...complianceWhere(query.compliance),
    ...(query.search
      ? {
          OR: [
            { name: { contains: query.search, mode: 'insensitive' } },
            { slug: { contains: query.search.toLowerCase() } },
          ],
        }
      : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.restaurant.findMany({
      where,
      select: restaurantSelect,
      orderBy: { createdAt: 'desc' },
      ...pageArgs(query),
    }),
    prisma.restaurant.count({ where }),
  ]);
  return { items: rows.map(toSummary), meta: pageMeta(query, total) };
}

export async function getRestaurant(id: string) {
  return toDetail(await findRestaurant(id));
}

// ---------- create ----------

/**
 * One transaction: Restaurant + OWNER user (new, or an existing restaurant-only user linked by email)
 * + OWNER membership (+ marks the source lead WON). The owner's temp password is returned once.
 */
export async function createRestaurant(
  req: Request,
  input: CreateRestaurantInput,
): Promise<CreateRestaurantResult> {
  await assertSlugAvailable(input.slug);

  const existingOwner = await prisma.user.findUnique({
    where: { email: input.owner.email },
    select: {
      id: true,
      name: true,
      email: true,
      platformRole: true,
      isActive: true,
      deletedAt: true,
    },
  });
  if (existingOwner) {
    if (existingOwner.deletedAt)
      throw AppError.conflict('The owner email belongs to a deleted user');
    if (existingOwner.platformRole) {
      throw AppError.conflict(
        'The owner email belongs to a Scanzaa team account; use another email',
      );
    }
    if (!existingOwner.isActive) throw AppError.conflict('The owner account is disabled');
  }

  // Manager / Cashier emails given with the website: refuse unusable ones before anything is created.
  for (const p of input.staff) {
    const u = await prisma.user.findUnique({
      where: { email: p.email },
      select: { platformRole: true, isActive: true, deletedAt: true },
    });
    const who = `The ${p.role.toLowerCase()} email`;
    if (u?.deletedAt) throw AppError.conflict(`${who} belongs to a deleted user`);
    if (u?.platformRole) throw AppError.conflict(`${who} belongs to a Scanzaa team account`);
    if (u && !u.isActive) throw AppError.conflict(`${who} belongs to a disabled account`);
  }

  if (input.leadId) {
    const lead = await prisma.lead.findUnique({
      where: { id: input.leadId },
      select: { restaurant: { select: { id: true } } },
    });
    if (!lead) throw AppError.badRequest('Lead not found', { field: 'leadId' });
    if (lead.restaurant) throw AppError.conflict('This lead already has a website');
  }

  const tempPassword = existingOwner ? null : generateTempPassword();
  const passwordHash = tempPassword ? await bcrypt.hash(tempPassword, BCRYPT_COST) : null;

  const { restaurant, owner } = await prisma.$transaction(async (tx) => {
    const created = await tx.restaurant.create({
      data: {
        name: input.name,
        slug: input.slug,
        status: input.status,
        qrOrdering: input.qrOrdering,
        waiterOrdering: input.waiterOrdering,
        kioskOrdering: input.kioskOrdering,
        address: input.address ?? null,
        phone: input.phone ?? null,
        logoUrl: input.logoUrl ?? null,
        taxPercent: input.taxPercent,
        theme: input.theme,
        createdById: req.auth!.userId,
        leadId: input.leadId ?? null,
      },
      select: { id: true },
    });

    const ownerUser =
      existingOwner ??
      (await tx.user.create({
        data: {
          name: input.owner.name,
          email: input.owner.email,
          phone: input.owner.phone ?? null,
          passwordHash: passwordHash!,
          mustChangePassword: true,
          createdById: req.auth!.userId,
        },
        select: { id: true, name: true, email: true },
      }));

    await tx.restaurantMember.create({
      data: { userId: ownerUser.id, restaurantId: created.id, role: 'OWNER' },
    });

    if (input.leadId) {
      await tx.lead.update({ where: { id: input.leadId }, data: { status: 'WON' } });
      await logActivity(
        req,
        {
          action: 'lead.convert',
          entityType: 'Lead',
          entityId: input.leadId,
          restaurantId: created.id,
          meta: { name: input.name },
        },
        tx,
      );
    }

    await logActivity(
      req,
      {
        action: 'restaurant.create',
        entityType: 'Restaurant',
        entityId: created.id,
        restaurantId: created.id,
        meta: {
          name: input.name,
          slug: input.slug,
          status: input.status,
          ownerId: ownerUser.id,
          ownerIsNewUser: !existingOwner,
          leadId: input.leadId ?? null,
        },
      },
      tx,
    );

    return { restaurant: await findRestaurant(created.id, tx), owner: ownerUser };
  });

  // Then the Manager / Cashier accounts (each recorded in the activity log by the staff module).
  const staff: CreateRestaurantResult['staff'] = [];
  for (const p of input.staff) {
    const made = await createStaff(req, restaurant.id, {
      name: p.name,
      email: p.email,
      role: p.role,
      ...(p.phone ? { phone: p.phone } : {}),
    });
    staff.push({
      name: made.member.name,
      email: made.member.email,
      role: p.role,
      isNewUser: made.isNewUser,
      tempPassword: made.tempPassword,
    });
  }

  return {
    restaurant: toDetail(restaurant),
    owner: { id: owner.id, name: owner.name, email: owner.email, isNewUser: !existingOwner },
    tempPassword,
    staff,
    warnings: checkThemeContrast(input.theme),
  };
}

// ---------- update ----------

export async function updateRestaurant(req: Request, id: string, input: UpdateRestaurantInput) {
  const auth = req.auth!;
  const before = await findRestaurant(id);

  if (input.slug !== undefined && input.slug !== before.slug) {
    if (!isPlatformAdmin(auth))
      throw AppError.forbidden('Only the Scanzaa team can change the web address');
    await assertSlugAvailable(input.slug, id);
  }

  // At least one way to order must stay on, counting the switches this request leaves unchanged.
  const channels = {
    qrOrdering: input.qrOrdering ?? before.qrOrdering,
    waiterOrdering: input.waiterOrdering ?? before.waiterOrdering,
    kioskOrdering: input.kioskOrdering ?? before.kioskOrdering,
  };
  if (!hasAnyOrderingChannel(channels)) {
    throw AppError.badRequest('Turn on at least one way to order: QR, waiter or kiosk');
  }

  const updated = await prisma.$transaction(async (tx) => {
    await tx.restaurant.update({ where: { id }, data: input });
    await logActivity(
      req,
      {
        action: 'restaurant.update',
        entityType: 'Restaurant',
        entityId: id,
        restaurantId: id,
        meta: { name: before.name, diff: diffOf(before, input) },
      },
      tx,
    );
    return findRestaurant(id, tx);
  });
  return toDetail(updated);
}

/** Replaces the whole theme (a missing `site` keeps the saved one). Contrast problems are returned as warnings; saving still succeeds. */
export async function updateTheme(
  req: Request,
  id: string,
  theme: TenantTheme,
): Promise<ThemeUpdateResult> {
  const before = await findRestaurant(id);
  // Screens that only edit the look (the Settings wizard) send no `site`: keep the website content.
  const previousSite = (before.theme as TenantTheme | null)?.site;
  if (!theme.site && previousSite) theme = { ...theme, site: previousSite };
  const updated = await prisma.$transaction(async (tx) => {
    await tx.restaurant.update({ where: { id }, data: { theme } });
    await logActivity(
      req,
      {
        action: 'restaurant.theme',
        entityType: 'Restaurant',
        entityId: id,
        restaurantId: id,
        meta: {
          name: before.name,
          diff: diffOf((before.theme as object | null) ?? {}, theme, { whole: true }),
        },
      },
      tx,
    );
    return findRestaurant(id, tx);
  });
  return { restaurant: toDetail(updated), warnings: checkThemeContrast(theme) };
}

export async function updateStatus(req: Request, id: string, input: UpdateRestaurantStatusInput) {
  const before = await findRestaurant(id);
  if (before.status === input.status) return toDetail(before);
  const updated = await prisma.$transaction(async (tx) => {
    await tx.restaurant.update({ where: { id }, data: { status: input.status } });
    await logActivity(
      req,
      {
        action: 'restaurant.status',
        entityType: 'Restaurant',
        entityId: id,
        restaurantId: id,
        meta: {
          name: before.name,
          diff: [{ field: 'status', from: before.status, to: input.status }],
        },
      },
      tx,
    );
    return findRestaurant(id, tx);
  });
  return toDetail(updated);
}

// ---------- delete ----------

/**
 * Soft delete (default): SUSPENDED + deletedAt; the slug stays reserved and data is kept.
 * Hard delete: Super Admin only, `confirm` must equal the slug; removes the restaurant and all its data
 * (members, menu, tables, orders). Activity logs are kept.
 */
export async function deleteRestaurant(req: Request, id: string, query: DeleteRestaurantQuery) {
  const auth = req.auth!;

  if (query.hard) {
    if (auth.platformRole !== 'SUPER_ADMIN')
      throw AppError.forbidden('Only a Super Admin can permanently delete');
    // A soft-deleted restaurant can still be hard-deleted.
    const target = await prisma.restaurant.findUnique({
      where: { id },
      select: { id: true, slug: true, name: true },
    });
    if (!target) throw AppError.notFound('Restaurant not found');
    if (query.confirm !== target.slug) {
      throw AppError.badRequest('To delete permanently, pass confirm=<the restaurant slug>', {
        field: 'confirm',
      });
    }
    await prisma.$transaction(async (tx) => {
      // Orders first: OrderItem → Dish is NO ACTION, and Postgres checks it when the cascaded dish delete
      // finishes — before the Restaurant → Order → OrderItem cascade would have removed the items.
      await tx.order.deleteMany({ where: { restaurantId: id } });
      await tx.restaurant.delete({ where: { id } });
      await logActivity(
        req,
        {
          action: 'restaurant.hardDelete',
          entityType: 'Restaurant',
          entityId: id,
          restaurantId: id,
          meta: { slug: target.slug, name: target.name },
        },
        tx,
      );
    });
    return { id, hard: true };
  }

  const target = await findRestaurant(id);
  await prisma.$transaction(async (tx) => {
    await tx.restaurant.update({
      where: { id },
      data: { status: 'SUSPENDED', deletedAt: new Date() },
    });
    await logActivity(
      req,
      {
        action: 'restaurant.delete',
        entityType: 'Restaurant',
        entityId: id,
        restaurantId: id,
        meta: { slug: target.slug, previousStatus: target.status },
      },
      tx,
    );
  });
  return { id, hard: false };
}

// ---------- public ----------

/** Drafts aren't open yet (404 RESTAURANT_NOT_PUBLISHED); suspended sites are paused (404 RESTAURANT_UNAVAILABLE). */
function assertPublic(status: RestaurantStatus) {
  if (status === 'DRAFT') {
    throw new AppError(404, 'RESTAURANT_NOT_PUBLISHED', 'This restaurant’s website isn’t open yet');
  }
  if (status !== 'ACTIVE') {
    throw new AppError(404, 'RESTAURANT_UNAVAILABLE', 'This restaurant is temporarily unavailable');
  }
}

/** For the staff sign-in page: any restaurant that isn't deleted. */
export async function getStaffSite(slug: string): Promise<StaffSiteDto> {
  const r = await prisma.restaurant.findFirst({
    where: { slug, deletedAt: null },
    select: { name: true, slug: true, logoUrl: true },
  });
  if (!r) throw AppError.notFound('Restaurant not found');
  return r;
}

/** Id of a restaurant whose public site is live (same 404 rules as getPublicRestaurant). */
export async function publicRestaurantId(slug: string): Promise<string> {
  const r = await prisma.restaurant.findUnique({
    where: { slug },
    select: { id: true, status: true, deletedAt: true },
  });
  if (!r || r.deletedAt) throw AppError.notFound('Restaurant not found');
  assertPublic(r.status);
  return r.id;
}

/** Public info for the tenant site. 404 NOT_FOUND if unknown, 404 RESTAURANT_NOT_PUBLISHED for a draft,
 * 404 RESTAURANT_UNAVAILABLE when suspended. */
export async function getPublicRestaurant(slug: string): Promise<PublicRestaurantDto> {
  const r = await prisma.restaurant.findUnique({
    where: { slug },
    select: {
      name: true,
      slug: true,
      status: true,
      deletedAt: true,
      qrOrdering: true,
      waiterOrdering: true,
      kioskOrdering: true,
      address: true,
      phone: true,
      logoUrl: true,
      currency: true,
      taxPercent: true,
      billing: { select: { pricesIncludeTax: true } },
      theme: true,
    },
  });
  if (!r || r.deletedAt) throw AppError.notFound('Restaurant not found');
  assertPublic(r.status);
  // The hub's rating comes from the restaurant's own guest feedback (Prompt 32), never from anywhere else.
  const fb = await prisma.feedback.aggregate({
    where: { restaurant: { slug } },
    _avg: { overall: true },
    _count: { _all: true },
  });
  return {
    rating:
      fb._count._all > 0
        ? { average: Math.round((fb._avg.overall ?? 0) * 10) / 10, count: fb._count._all }
        : null,
    name: r.name,
    slug: r.slug,
    qrOrdering: r.qrOrdering,
    waiterOrdering: r.waiterOrdering,
    kioskOrdering: r.kioskOrdering,
    address: r.address,
    phone: r.phone,
    logoUrl: r.logoUrl,
    currency: r.currency,
    taxPercent: r.taxPercent,
    pricesIncludeTax: r.billing?.pricesIncludeTax ?? false,
    theme: r.theme as TenantTheme,
  };
}
