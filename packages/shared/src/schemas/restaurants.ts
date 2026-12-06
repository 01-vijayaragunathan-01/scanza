import { z } from 'zod';
import { OrderingMode, RestaurantStatus } from '../enums';
import { slugSchema } from '../slug';
import { tenantThemeSchema } from '../theme';
import { emailSchema } from './auth';
import { nameSchema, paginationQuerySchema, phoneSchema, searchSchema } from './common';

const restaurantName = z.string().trim().min(2, 'At least 2 characters').max(80);
const address = z.string().trim().min(3).max(300);
const httpUrl = z.url({ protocol: /^https?$/, error: 'Use an http(s) URL' }).max(500);
/** GST slabs go up to 28%. */
const taxPercent = z.number().int().min(0).max(28);

export const createRestaurantSchema = z.object({
  name: restaurantName,
  slug: slugSchema,
  orderingMode: z.enum(OrderingMode).default('BOTH'),
  address: address.optional(),
  phone: phoneSchema.optional(),
  logoUrl: httpUrl.optional(),
  taxPercent: taxPercent.default(5),
  theme: tenantThemeSchema,
  /** Wizard: "Save as draft" or "Publish". */
  status: z.enum([RestaurantStatus.DRAFT, RestaurantStatus.ACTIVE]).default('DRAFT'),
  owner: z.object({ name: nameSchema, email: emailSchema, phone: phoneSchema.optional() }),
  /** When created from a lead (POST /leads/:id/convert). */
  leadId: z.string().trim().min(1).max(64).optional(),
});
export type CreateRestaurantInput = z.infer<typeof createRestaurantSchema>;

export const updateRestaurantSchema = z
  .object({
    name: restaurantName,
    /** Platform admins only — changing it breaks printed QR codes. */
    slug: slugSchema,
    orderingMode: z.enum(OrderingMode),
    address: address.nullable(),
    phone: phoneSchema.nullable(),
    logoUrl: httpUrl.nullable(),
    taxPercent,
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });
export type UpdateRestaurantInput = z.infer<typeof updateRestaurantSchema>;

export const updateRestaurantStatusSchema = z.object({ status: z.enum(RestaurantStatus) });
export type UpdateRestaurantStatusInput = z.infer<typeof updateRestaurantStatusSchema>;

export const listRestaurantsQuerySchema = paginationQuerySchema.extend({
  search: searchSchema.optional(),
  status: z.enum(RestaurantStatus).optional(),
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
