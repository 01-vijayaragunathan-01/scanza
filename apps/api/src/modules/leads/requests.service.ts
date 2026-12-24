import {
  stageOf,
  websiteBriefSchema,
  type LeadNoteDto,
  type ListRequestsQuery,
  type RequestCountsDto,
  type RequestQueueItemDto,
  type WebsiteBrief,
  type WebsiteRequestDto,
} from '@scanzaa/shared';
import type { Prisma } from '@prisma/client';
import type { Request } from 'express';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { nanoid } from 'nanoid';
import sharp from 'sharp';
import { diffOf, logActivity } from '../../lib/activity';
import { env } from '../../config/env';
import { prisma } from '../../lib/prisma';
import { tenantSiteUrl } from '../../lib/tenantUrl';
import { uploadRoot } from '../../lib/uploads';
import type { AuthContext } from '../../types/express';
import { AppError } from '../../utils/AppError';
import { isOwnOnly } from './leads.service';

/**
 * Website requests and lead notes (SCANZAA.md Prompt 35). A Sales Executive works on their own leads only; the
 * Scanzaa team (Super Admin, Admin) sees every request and picks them up.
 */

const requestInclude = {
  pickedUpBy: { select: { id: true, name: true } },
} satisfies Prisma.WebsiteRequestInclude;

/** The lead (in the caller's scope) with what a request needs. */
async function leadFor(auth: AuthContext, id: string) {
  const lead = await prisma.lead.findFirst({
    where: { id, ...(isOwnOnly(auth) ? { assignedToId: auth.userId } : {}) },
    select: {
      id: true,
      restaurantName: true,
      city: true,
      assignedToId: true,
      request: { include: requestInclude },
      restaurant: { select: { id: true, name: true, slug: true, status: true } },
    },
  });
  if (!lead) throw AppError.notFound('Lead not found');
  return lead;
}
type LeadRow = Awaited<ReturnType<typeof leadFor>>;

function toDto(lead: Pick<LeadRow, 'id' | 'city' | 'request' | 'restaurant'>): WebsiteRequestDto {
  const r = lead.request;
  const brief = r
    ? websiteBriefSchema.parse(r.brief)
    : websiteBriefSchema.parse({ address: lead.city ?? '' });
  const status = r?.status ?? 'DRAFT';
  return {
    leadId: lead.id,
    status,
    stage: stageOf(status, lead.restaurant),
    brief,
    submittedAt: r?.submittedAt?.toISOString() ?? null,
    pickedUpBy: r?.pickedUpBy ?? null,
    pickedUpAt: r?.pickedUpAt?.toISOString() ?? null,
    updatedAt: r?.updatedAt.toISOString() ?? null,
    restaurant: lead.restaurant
      ? { ...lead.restaurant, siteUrl: tenantSiteUrl(lead.restaurant.slug) }
      : null,
  };
}

export async function getRequest(auth: AuthContext, leadId: string) {
  return toDto(await leadFor(auth, leadId));
}

/** Files must be this lead's own uploads (POST /leads/:id/files). */
const leadFilePrefix = (leadId: string) => `${env.UPLOAD_PUBLIC_URL}/leads/${leadId}/`;
function assertFiles(leadId: string, brief: WebsiteBrief) {
  const prefix = leadFilePrefix(leadId);
  for (const f of brief.files) {
    if (
      !f.url.startsWith(prefix) ||
      !/^[A-Za-z0-9_-]{8,64}\.(webp|pdf)$/.test(f.url.slice(prefix.length))
    ) {
      throw AppError.badRequest('Upload files with “Add files” first');
    }
  }
}

export async function saveRequest(req: Request, leadId: string, brief: WebsiteBrief) {
  const auth = req.auth!;
  const lead = await leadFor(auth, leadId);
  if (lead.restaurant) throw AppError.conflict('This lead already has a website');
  if (lead.request?.status === 'IN_SETUP' && isOwnOnly(auth)) {
    throw AppError.conflict('The Scanzaa team is setting this up: send changes as a note');
  }
  assertFiles(leadId, brief);
  const before = lead.request ? websiteBriefSchema.parse(lead.request.brief) : null;
  await prisma.$transaction(async (tx) => {
    await tx.websiteRequest.upsert({
      where: { leadId },
      create: { leadId, brief },
      update: { brief },
    });
    await logActivity(
      req,
      {
        action: 'lead.request.save',
        entityType: 'Lead',
        entityId: leadId,
        meta: { restaurantName: lead.restaurantName, diff: diffOf(before ?? {}, brief) },
      },
      tx,
    );
  });
  return getRequest(auth, leadId);
}

/** "Send to Scanzaa team". */
export async function submitRequest(req: Request, leadId: string) {
  const auth = req.auth!;
  const lead = await leadFor(auth, leadId);
  if (lead.restaurant) throw AppError.conflict('This lead already has a website');
  if (!lead.request) throw AppError.badRequest('Fill in the website request first');
  if (lead.request.status !== 'DRAFT') return toDto(lead);
  await prisma.$transaction(async (tx) => {
    await tx.websiteRequest.update({
      where: { leadId },
      data: { status: 'SUBMITTED', submittedAt: new Date() },
    });
    // A website was asked for: the lead is past first contact.
    await tx.lead.updateMany({
      where: { id: leadId, status: { in: ['NEW', 'CONTACTED'] } },
      data: { status: 'DEMO' },
    });
    await logActivity(
      req,
      {
        action: 'lead.request.submit',
        entityType: 'Lead',
        entityId: leadId,
        meta: { restaurantName: lead.restaurantName },
      },
      tx,
    );
  });
  return getRequest(auth, leadId);
}

/** The Scanzaa team picks a request up. */
export async function startRequest(req: Request, leadId: string) {
  const auth = req.auth!;
  const lead = await leadFor(auth, leadId);
  if (!lead.request || lead.request.status === 'DRAFT') {
    throw AppError.conflict('This request has not been sent to the team yet');
  }
  if (lead.request.status === 'IN_SETUP') return toDto(lead);
  await prisma.$transaction(async (tx) => {
    await tx.websiteRequest.update({
      where: { leadId },
      data: { status: 'IN_SETUP', pickedUpById: auth.userId, pickedUpAt: new Date() },
    });
    await logActivity(
      req,
      {
        action: 'lead.request.start',
        entityType: 'Lead',
        entityId: leadId,
        meta: { restaurantName: lead.restaurantName },
      },
      tx,
    );
  });
  return getRequest(auth, leadId);
}

/** The team's queue: requests sent to them, newest first (drafts stay with sales). */
export async function listRequests(query: ListRequestsQuery): Promise<RequestQueueItemDto[]> {
  const rows = await prisma.websiteRequest.findMany({
    where: { status: { not: 'DRAFT' } },
    orderBy: { submittedAt: 'desc' },
    include: {
      ...requestInclude,
      lead: {
        select: {
          id: true,
          restaurantName: true,
          contactName: true,
          phone: true,
          city: true,
          assignedTo: { select: { id: true, name: true } },
          restaurant: { select: { id: true, name: true, slug: true, status: true } },
        },
      },
    },
    take: 200,
  });
  return rows
    .map((r) => ({
      ...toDto({ id: r.leadId, city: r.lead.city, request: r, restaurant: r.lead.restaurant }),
      lead: {
        id: r.lead.id,
        restaurantName: r.lead.restaurantName,
        contactName: r.lead.contactName,
        phone: r.lead.phone,
        city: r.lead.city,
      },
      salesExecutive: r.lead.assignedTo,
    }))
    .filter((r) => query.stage === 'ALL' || r.stage === query.stage);
}

/** Counts by stage (sales: their own leads). Leads without a request don't count. */
export async function requestCounts(auth: AuthContext): Promise<RequestCountsDto> {
  const rows = await prisma.websiteRequest.findMany({
    where: isOwnOnly(auth) ? { lead: { assignedToId: auth.userId } } : {},
    select: { status: true, lead: { select: { restaurant: { select: { status: true } } } } },
  });
  const counts: RequestCountsDto = { DRAFT: 0, SUBMITTED: 0, IN_SETUP: 0, LIVE: 0 };
  for (const r of rows) counts[stageOf(r.status, r.lead.restaurant)] += 1;
  return counts;
}

// ---------- notes ----------

export async function listNotes(auth: AuthContext, leadId: string): Promise<LeadNoteDto[]> {
  await leadFor(auth, leadId);
  const rows = await prisma.leadNote.findMany({
    where: { leadId },
    orderBy: { createdAt: 'asc' },
    include: { author: { select: { id: true, name: true, platformRole: true } } },
    take: 500,
  });
  return rows.map((n) => ({
    id: n.id,
    body: n.body,
    createdAt: n.createdAt.toISOString(),
    author: { id: n.author.id, name: n.author.name, role: n.author.platformRole },
  }));
}

export async function addNote(req: Request, leadId: string, body: string): Promise<LeadNoteDto> {
  const auth = req.auth!;
  const lead = await leadFor(auth, leadId);
  const note = await prisma.$transaction(async (tx) => {
    const n = await tx.leadNote.create({
      data: { leadId, authorId: auth.userId, body },
      include: { author: { select: { id: true, name: true, platformRole: true } } },
    });
    await logActivity(
      req,
      {
        action: 'lead.note',
        entityType: 'Lead',
        entityId: leadId,
        meta: { restaurantName: lead.restaurantName, note: body.slice(0, 200) },
      },
      tx,
    );
    return n;
  });
  return {
    id: note.id,
    body: note.body,
    createdAt: note.createdAt.toISOString(),
    author: { id: note.author.id, name: note.author.name, role: note.author.platformRole },
  };
}

// ---------- files ----------

const isPdf = (b: Buffer) => b.subarray(0, 5).toString('latin1') === '%PDF-';

/** A logo, menu PDF or photo for the request: kept with the lead and added to its file list. */
export async function addFile(req: Request, leadId: string, file: Express.Multer.File | undefined) {
  if (!file) throw AppError.badRequest('Attach a PDF or an image in the "file" field');
  const auth = req.auth!;
  const lead = await leadFor(auth, leadId);
  if (lead.restaurant) throw AppError.conflict('This lead already has a website');
  const current = lead.request
    ? websiteBriefSchema.parse(lead.request.brief)
    : websiteBriefSchema.parse({ address: lead.city ?? '' });
  if (current.files.length >= 20) throw AppError.badRequest('A request can hold up to 20 files');

  let data: Buffer;
  let kind: 'pdf' | 'image';
  if (isPdf(file.buffer)) {
    data = file.buffer;
    kind = 'pdf';
  } else if (file.mimetype === 'application/pdf') {
    throw AppError.badRequest('This file is not a valid PDF');
  } else {
    try {
      data = await sharp(file.buffer, { limitInputPixels: 40_000_000 })
        .rotate()
        .resize({ width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 85 })
        .toBuffer();
    } catch {
      throw AppError.badRequest('This file is not a valid JPG, PNG or WebP image');
    }
    kind = 'image';
  }
  const dir = path.resolve(uploadRoot(), 'leads', leadId);
  if (path.dirname(dir) !== path.resolve(uploadRoot(), 'leads'))
    throw AppError.badRequest('Invalid lead');
  await mkdir(dir, { recursive: true });
  const fileName = `${nanoid(16)}.${kind === 'pdf' ? 'pdf' : 'webp'}`;
  await writeFile(path.join(dir, fileName), data);
  const entry = {
    url: `${leadFilePrefix(leadId)}${fileName}`,
    name: (file.originalname || fileName).slice(0, 120),
    kind,
  };
  const brief = { ...current, files: [...current.files, entry] };
  await prisma.$transaction(async (tx) => {
    await tx.websiteRequest.upsert({
      where: { leadId },
      create: { leadId, brief },
      update: { brief },
    });
    await logActivity(
      req,
      {
        action: 'lead.file',
        entityType: 'Lead',
        entityId: leadId,
        meta: { restaurantName: lead.restaurantName, name: entry.name, kind, bytes: data.length },
      },
      tx,
    );
  });
  return getRequest(auth, leadId);
}
