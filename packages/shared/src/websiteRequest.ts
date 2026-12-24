import { z } from 'zod';

/**
 * Website requests (SCANZAA.md Prompt 35): what a Sales Executive collects from a restaurant owner and hands to the
 * Scanzaa team, who build the website from it. One request per lead, plus a notes thread on the lead.
 */

export const WebsiteRequestStatus = {
  DRAFT: 'DRAFT',
  SUBMITTED: 'SUBMITTED',
  IN_SETUP: 'IN_SETUP',
} as const;
export type WebsiteRequestStatus = (typeof WebsiteRequestStatus)[keyof typeof WebsiteRequestStatus];
/** Where a request is, as people see it: LIVE once its website is published. */
export type RequestStage = 'DRAFT' | 'SUBMITTED' | 'IN_SETUP' | 'LIVE';
export const REQUEST_STAGE_LABEL: Record<RequestStage, string> = {
  DRAFT: 'Draft',
  SUBMITTED: 'Waiting on the team',
  IN_SETUP: 'In setup',
  LIVE: 'Live',
};

export const LEAD_FILE_MAX_BYTES = 10 * 1024 * 1024;
export const MAX_REQUEST_FILES = 20;
const count = (max: number) => z.number().int().min(0).max(max);
const text = (max: number) => z.string().trim().max(max);

export const requestFileSchema = z.object({
  url: z.url({ protocol: /^https?$/ }).max(500),
  name: text(120),
  kind: z.enum(['pdf', 'image']),
});
export type RequestFile = z.infer<typeof requestFileSchema>;

export const websiteBriefSchema = z.object({
  cuisine: text(120).default(''),
  address: text(300).default(''),
  ordering: z
    .object({ qr: z.boolean(), waiter: z.boolean(), kiosk: z.boolean() })
    .default({ qr: true, waiter: true, kiosk: false }),
  tables: count(500).default(0),
  staff: z
    .object({ managers: count(50), cashiers: count(50), waiters: count(200), chefs: count(200) })
    .default({ managers: 1, cashiers: 0, waiters: 0, chefs: 0 }),
  /** Look and feel: colours, mood, websites they like. */
  style: text(500).default(''),
  /** Offers / combos they run. */
  offers: text(500).default(''),
  notes: text(2000).default(''),
  files: z.array(requestFileSchema).max(MAX_REQUEST_FILES).default([]),
});
export type WebsiteBrief = z.infer<typeof websiteBriefSchema>;

/** PUT /leads/:id/request */
export const saveRequestSchema = z.object({ brief: websiteBriefSchema });
export type SaveRequestInput = z.infer<typeof saveRequestSchema>;

/** POST /leads/:id/notes */
export const createLeadNoteSchema = z.object({
  body: z.string().trim().min(1, 'Write something').max(2000),
});
export type CreateLeadNoteInput = z.infer<typeof createLeadNoteSchema>;

/** GET /platform/requests */
export const listRequestsQuerySchema = z.object({
  stage: z.enum(['SUBMITTED', 'IN_SETUP', 'LIVE', 'ALL']).default('ALL'),
});
export type ListRequestsQuery = z.infer<typeof listRequestsQuerySchema>;

export type WebsiteRequestDto = {
  leadId: string;
  status: WebsiteRequestStatus;
  stage: RequestStage;
  brief: WebsiteBrief;
  submittedAt: string | null;
  pickedUpBy: { id: string; name: string } | null;
  pickedUpAt: string | null;
  updatedAt: string | null;
  /** The website made from it, once there is one. */
  restaurant: { id: string; name: string; slug: string; status: string; siteUrl: string } | null;
};

export type RequestQueueItemDto = WebsiteRequestDto & {
  lead: {
    id: string;
    restaurantName: string;
    contactName: string;
    phone: string;
    city: string | null;
  };
  salesExecutive: { id: string; name: string };
};

export type LeadNoteDto = {
  id: string;
  body: string;
  createdAt: string;
  author: { id: string; name: string; role: string | null };
};

/** Overview counts of website requests (sales: their own). */
export type RequestCountsDto = Record<RequestStage, number>;

export const stageOf = (
  status: WebsiteRequestStatus,
  restaurant: { status: string } | null,
): RequestStage => (restaurant ? (restaurant.status === 'ACTIVE' ? 'LIVE' : 'IN_SETUP') : status);
