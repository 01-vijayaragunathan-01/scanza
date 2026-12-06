import {
  isOwnScoped,
  Permission,
  type LeadAssigneeDto,
  type LeadConversionPrefill,
  type LeadDto,
} from '@renza/shared';
import type { Prisma } from '@prisma/client';
import type { Request } from 'express';
import { logActivity } from '../../lib/activity';
import { prisma } from '../../lib/prisma';
import type { AuthContext } from '../../types/express';
import { AppError } from '../../utils/AppError';
import { pageArgs, pageMeta } from '../../utils/pagination';
import type { CreateLeadInput, ListLeadsQuery, UpdateLeadInput } from './leads.schema';

const leadInclude = {
  assignedTo: { select: { id: true, name: true, email: true } },
  restaurant: { select: { id: true, name: true, slug: true } },
} satisfies Prisma.LeadInclude;

type LeadRow = Prisma.LeadGetPayload<{ include: typeof leadInclude }>;

function toDto(l: LeadRow): LeadDto {
  return {
    id: l.id,
    restaurantName: l.restaurantName,
    contactName: l.contactName,
    phone: l.phone,
    email: l.email,
    city: l.city,
    status: l.status,
    notes: l.notes,
    assignedTo: l.assignedTo,
    restaurant: l.restaurant,
    createdAt: l.createdAt.toISOString(),
    updatedAt: l.updatedAt.toISOString(),
  };
}

/** Sales executives only ever see / touch leads assigned to them (Part 5 "own"). */
const isOwnOnly = (auth: AuthContext) => isOwnScoped(auth.platformRole, Permission.LEADS_MANAGE);
const scope = (auth: AuthContext): Prisma.LeadWhereInput =>
  isOwnOnly(auth) ? { assignedToId: auth.userId } : {};

/** Leads can only be assigned to an active SALES_EXECUTIVE. */
async function assertAssignee(userId: string) {
  const ok = await prisma.user.count({
    where: { id: userId, platformRole: 'SALES_EXECUTIVE', isActive: true, deletedAt: null },
  });
  if (!ok) throw AppError.badRequest('Leads can only be assigned to an active sales executive');
}

/** 404 (not 403) for leads outside the caller's scope, so their existence isn't revealed. */
async function findLead(auth: AuthContext, id: string) {
  const lead = await prisma.lead.findFirst({ where: { id, ...scope(auth) }, include: leadInclude });
  if (!lead) throw AppError.notFound('Lead not found');
  return lead;
}

export async function listLeads(auth: AuthContext, query: ListLeadsQuery) {
  const where: Prisma.LeadWhereInput = {
    ...scope(auth),
    ...(query.status ? { status: query.status } : {}),
    ...(!isOwnOnly(auth) && query.assignedToId ? { assignedToId: query.assignedToId } : {}),
    ...(query.search
      ? {
          OR: (['restaurantName', 'contactName', 'phone', 'city'] as const).map((field) => ({
            [field]: { contains: query.search, mode: 'insensitive' as const },
          })),
        }
      : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.lead.findMany({
      where,
      include: leadInclude,
      orderBy: { updatedAt: 'desc' },
      ...pageArgs(query),
    }),
    prisma.lead.count({ where }),
  ]);
  return { items: rows.map(toDto), meta: pageMeta(query, total) };
}

export async function getLead(auth: AuthContext, id: string) {
  return toDto(await findLead(auth, id));
}

export async function listAssignees(): Promise<LeadAssigneeDto[]> {
  return prisma.user.findMany({
    where: { platformRole: 'SALES_EXECUTIVE', isActive: true, deletedAt: null },
    select: { id: true, name: true, email: true },
    orderBy: { name: 'asc' },
  });
}

export async function createLead(req: Request, input: CreateLeadInput) {
  const auth = req.auth!;
  let assignedToId: string;
  if (isOwnOnly(auth)) {
    assignedToId = auth.userId; // sales execs always create leads for themselves
  } else {
    if (!input.assignedToId) throw AppError.badRequest('Choose a sales executive for this lead');
    await assertAssignee(input.assignedToId);
    assignedToId = input.assignedToId;
  }

  const lead = await prisma.$transaction(async (tx) => {
    const created = await tx.lead.create({
      data: {
        restaurantName: input.restaurantName,
        contactName: input.contactName,
        phone: input.phone,
        email: input.email ?? null,
        city: input.city ?? null,
        status: input.status ?? 'NEW',
        notes: input.notes ?? null,
        assignedToId,
      },
      include: leadInclude,
    });
    await logActivity(
      req,
      {
        action: 'lead.create',
        entityType: 'Lead',
        entityId: created.id,
        meta: { restaurantName: created.restaurantName, assignedToId },
      },
      tx,
    );
    return created;
  });
  return toDto(lead);
}

export async function updateLead(req: Request, id: string, input: UpdateLeadInput) {
  const auth = req.auth!;
  const before = await findLead(auth, id);

  if (input.assignedToId !== undefined && input.assignedToId !== before.assignedToId) {
    if (isOwnOnly(auth)) throw AppError.forbidden('Only admins can reassign leads');
    await assertAssignee(input.assignedToId);
  }

  const lead = await prisma.$transaction(async (tx) => {
    const updated = await tx.lead.update({ where: { id }, data: input, include: leadInclude });
    await logActivity(
      req,
      {
        action: 'lead.update',
        entityType: 'Lead',
        entityId: id,
        meta: { changes: input, previousStatus: before.status },
      },
      tx,
    );
    return updated;
  });
  return toDto(lead);
}

/** URL-safe slug suggestion; final validation and availability are checked by the wizard (Prompt 6). */
function suggestSlug(name: string): string {
  return (
    name
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40)
      .replace(/-+$/g, '') || 'restaurant'
  );
}

/** Pre-fill for the Add Website wizard. Creates nothing. */
export async function convertLead(auth: AuthContext, id: string): Promise<LeadConversionPrefill> {
  const lead = await findLead(auth, id);
  if (lead.restaurant) throw AppError.conflict('This lead already has a website');
  return {
    leadId: lead.id,
    name: lead.restaurantName,
    suggestedSlug: suggestSlug(lead.restaurantName),
    phone: lead.phone,
    address: lead.city,
    owner: { name: lead.contactName, email: lead.email, phone: lead.phone },
  };
}
