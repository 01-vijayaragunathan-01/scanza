import { z } from 'zod';
import { hasAnyOrderingChannel, RestaurantStatus } from '../enums';
import { slugSchema } from '../slug';
import { tenantThemeSchema } from '../theme';
import { emailSchema } from './auth';
import { nameSchema, paginationQuerySchema, phoneSchema, searchSchema } from './common';

const restaurantName = z.string().trim().min(2, 'At least 2 characters').max(80);
const address = z.string().trim().min(3).max(300);
const httpUrl = z.url({ protocol: /^https?$/, error: 'Use an http(s) URL' }).max(500);
/** GST slabs go up to 28%. */
const taxPercent = z.number().int().min(0).max(28);

const NO_CHANNEL = 'Turn on at least one way to order: QR, waiter or kiosk';

export const createRestaurantSchema = z
  .object({
    name: restaurantName,
    slug: slugSchema,
    /** Ordering channels (Prompt 21): any combination, at least one on. */
    qrOrdering: z.boolean().default(true),
    waiterOrdering: z.boolean().default(true),
    kioskOrdering: z.boolean().default(false),
    address: address.optional(),
    phone: phoneSchema.optional(),
    logoUrl: httpUrl.optional(),
    taxPercent: taxPercent.default(5),
    theme: tenantThemeSchema,
    /** Wizard: "Save as draft" or "Publish". */
    status: z.enum([RestaurantStatus.DRAFT, RestaurantStatus.ACTIVE]).default('DRAFT'),
    owner: z.object({ name: nameSchema, email: emailSchema, phone: phoneSchema.optional() }),
    /** Optional Manager / Cashier accounts made with the website (2026-12-24); Waiters and Chefs come later. */
    staff: z
      .array(
        z.object({
          name: nameSchema,
          email: emailSchema,
          phone: phoneSchema.optional(),
          role: z.enum(['MANAGER', 'CASHIER']),
        }),
      )
      .max(4)
      .default([]),
    /** When created from a lead (POST /leads/:id/convert). */
    leadId: z.string().trim().min(1).max(64).optional(),
  })
  .refine(hasAnyOrderingChannel, { message: NO_CHANNEL, path: ['qrOrdering'] })
  .refine(
    (v) => {
      const emails = [v.owner.email, ...v.staff.map((s) => s.email)];
      return new Set(emails).size === emails.length;
    },
    { message: 'Each person needs their own email', path: ['staff'] },
  );
export type CreateRestaurantInput = z.infer<typeof createRestaurantSchema>;

export const updateRestaurantSchema = z
  .object({
    name: restaurantName,
    /** Platform admins only — changing it breaks printed QR codes. */
    slug: slugSchema,
    qrOrdering: z.boolean(),
    waiterOrdering: z.boolean(),
    kioskOrdering: z.boolean(),
    address: address.nullable(),
    phone: phoneSchema.nullable(),
    logoUrl: httpUrl.nullable(),
    taxPercent,
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' })
  // Turning every channel off in one request; partial updates are checked against the saved ones in the API.
  .refine(
    (v) => !(v.qrOrdering === false && v.waiterOrdering === false && v.kioskOrdering === false),
    {
      message: NO_CHANNEL,
      path: ['qrOrdering'],
    },
  );
export type UpdateRestaurantInput = z.infer<typeof updateRestaurantSchema>;

export const updateRestaurantStatusSchema = z.object({ status: z.enum(RestaurantStatus) });
export type UpdateRestaurantStatusInput = z.infer<typeof updateRestaurantStatusSchema>;

export const listRestaurantsQuerySchema = paginationQuerySchema.extend({
  search: searchSchema.optional(),
  status: z.enum(RestaurantStatus).optional(),
  /** Billing compliance (Prompt 23): MISSING = no GSTIN and no FSSAI entered yet. */
  compliance: z.enum(['UNVERIFIED', 'VERIFIED', 'REJECTED', 'MISSING']).optional(),
});
export type ListRestaurantsQuery = z.infer<typeof listRestaurantsQuerySchema>;

export const checkSlugQuerySchema = z.object({ slug: z.string().trim().toLowerCase().max(100) });
export type CheckSlugQuery = z.infer<typeof checkSlugQuerySchema>;

/** DELETE /restaurants/:rid — soft by default; `hard=true&confirm=<slug>` (Super Admin) deletes for good. */
export const deleteRestaurantQuerySchema = z.object({
  hard: z.stringbool().optional(),
  confirm: z.string().trim().max(100).optional(),
});
export type DeleteRestaurantQuery = z.infer<typeof deleteRestaurantQuerySchema>;

export const restaurantParamSchema = z.object({ rid: z.string().trim().min(1).max(64) });
export const slugParamSchema = z.object({ slug: z.string().trim().toLowerCase().min(1).max(100) });
