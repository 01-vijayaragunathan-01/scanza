import { env } from '../../config/env';
import { logger } from '../../lib/logger';
import { prisma } from '../../lib/prisma';
import { AppError } from '../../utils/AppError';
import type { PublicLeadInput } from './leads.schema';

/** A form filled in faster than this is almost certainly a script. */
const MIN_FORM_MS = 2500;
/** The same phone number asking again within this window doesn't create a second lead. */
const DUPLICATE_WINDOW_MS = 24 * 60 * 60 * 1000;
const OPEN_STATUSES = ['NEW', 'CONTACTED', 'DEMO'] as const;

/**
 * Who gets a lead from the website: PUBLIC_LEAD_ASSIGNEE_EMAIL if that is an active sales executive, else the
 * active sales executive with the fewest open leads, else the first active Super Admin (an admin can reassign).
 */
async function pickAssignee(): Promise<string> {
  const active = { isActive: true, deletedAt: null } as const;
  if (env.PUBLIC_LEAD_ASSIGNEE_EMAIL) {
    const configured = await prisma.user.findFirst({
      where: {
        ...active,
        email: env.PUBLIC_LEAD_ASSIGNEE_EMAIL.toLowerCase(),
        platformRole: 'SALES_EXECUTIVE',
      },
      select: { id: true },
    });
    if (configured) return configured.id;
    logger.warn('PUBLIC_LEAD_ASSIGNEE_EMAIL is not an active sales executive; picking one instead');
  }
  const sales = await prisma.user.findMany({
    where: { ...active, platformRole: 'SALES_EXECUTIVE' },
    select: {
      id: true,
      _count: { select: { assignedLeads: { where: { status: { in: [...OPEN_STATUSES] } } } } },
    },
    orderBy: { createdAt: 'asc' },
  });
  if (sales.length > 0) {
    return sales.reduce((a, b) => (b._count.assignedLeads < a._count.assignedLeads ? b : a)).id;
  }
  const admin = await prisma.user.findFirst({
    where: { ...active, platformRole: 'SUPER_ADMIN' },
    select: { id: true },
    orderBy: { createdAt: 'asc' },
  });
  if (!admin) throw AppError.serviceUnavailable('We cannot take requests right now');
  return admin.id;
}

/**
 * Saves a demo request from the landing page as a NEW lead. Likely bots (honeypot filled, form sent too fast)
 * and repeats from the same phone within a day get the same success answer but save nothing, so a script
 * learns nothing from the response. No ActivityLog row: there is no signed-in actor (like guest QR orders).
 */
export async function createPublicLead(input: PublicLeadInput, ip: string | undefined) {
  if (input.website || (input.formMs !== undefined && input.formMs < MIN_FORM_MS)) {
    logger.info({ ip, reason: input.website ? 'honeypot' : 'too-fast' }, 'public lead dropped');
    return;
  }
  const recent = await prisma.lead.count({
    where: { phone: input.phone, createdAt: { gte: new Date(Date.now() - DUPLICATE_WINDOW_MS) } },
  });
  if (recent > 0) return;

  const notes = ['Demo request from the website.', input.message?.trim()]
    .filter(Boolean)
    .join('\n\n');
  const lead = await prisma.lead.create({
    data: {
      restaurantName: input.restaurantName,
      contactName: input.contactName,
      phone: input.phone,
      email: input.email || null,
      city: input.city || null,
      notes,
      assignedToId: await pickAssignee(),
    },
    select: { id: true, assignedToId: true },
  });
  logger.info({ leadId: lead.id, assignedToId: lead.assignedToId }, 'public lead created');
}
