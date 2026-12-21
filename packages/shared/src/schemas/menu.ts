import { z } from 'zod';
import { DishPricing, DishType, MAX_COMBO_ITEMS, MAX_DISH_OPTIONS } from '../dishes';
import { paginationQuerySchema, searchSchema } from './common';

const id = z.string().trim().min(1).max(64);

export const menuParamSchema = z.object({ rid: id });
export const menuItemParamSchema = z.object({ rid: id, id });

/** Max dish price: ₹1,00,000 (in paise). */
export const MAX_DISH_PRICE_PAISE = 10_000_000;
export const SPICE_LEVELS = [0, 1, 2, 3] as const;

const notEmpty = (v: object) => Object.keys(v).length > 0;
const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const NOTHING = { message: 'Nothing to update' };

/** A full list of ids in the new order (every live category / every live dish of one category). */
const idList = z
  .array(id)
  .min(1)
  .max(500)
  .refine((ids) => new Set(ids).size === ids.length, { message: 'Duplicate ids' });

// ---------- categories ----------

const categoryName = z.string().trim().min(1, 'Enter a name').max(60);

export const createCategorySchema = z.object({
  name: categoryName,
  isActive: z.boolean().optional(),
});
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;

export const updateCategorySchema = createCategorySchema.partial().refine(notEmpty, NOTHING);
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;

export const reorderCategoriesSchema = z.object({ ids: idList });
export type ReorderCategoriesInput = z.infer<typeof reorderCategoriesSchema>;

// ---------- dishes ----------

const dishFields = {
  categoryId: id,
  name: z.string().trim().min(2, 'At least 2 characters').max(80),
  description: z.string().trim().max(500).nullable(),
  priceInPaise: z.number().int().min(0).max(MAX_DISH_PRICE_PAISE),
  /** Must be an image uploaded for this restaurant (POST /uploads/image). */
  imageUrl: z
    .url({ protocol: /^https?$/ })
    .max(500)
    .nullable(),
  isVeg: z.boolean(),
  spiceLevel: z.number().int().min(0).max(3),
  isAvailable: z.boolean(),
  isFeatured: z.boolean(),
  prepTimeMins: z.number().int().min(1).max(240).nullable(),
  pricing: z.enum(DishPricing),
  dishType: z.enum(DishType),
  typeTag: z.string().trim().max(30).nullable(),
  specialPriceInPaise: z.number().int().min(0).max(MAX_DISH_PRICE_PAISE).nullable(),
  availableFrom: ymd.nullable(),
  availableTo: ymd.nullable(),
  topImageUrl: z
    .url({ protocol: /^https?$/ })
    .max(500)
    .nullable(),
  options: z
    .array(
      z.object({
        name: z.string().trim().min(1, 'Name the option').max(30),
        priceInPaise: z.number().int().min(0).max(MAX_DISH_PRICE_PAISE),
      }),
    )
    .max(MAX_DISH_OPTIONS),
  /** Prompt 31: a combo; null or empty = an ordinary dish. */
  comboItems: z
    .array(
      z.object({
        name: z.string().trim().min(1, 'Name the item').max(60),
        quantity: z.number().int().min(1).max(20),
      }),
    )
    .max(MAX_COMBO_ITEMS)
    .nullable(),
};

type PricingDraft = {
  pricing?: DishPricing | undefined;
  dishType?: DishType | undefined;
  specialPriceInPaise?: number | null | undefined;
  availableFrom?: string | null | undefined;
  availableTo?: string | null | undefined;
  options?: { name: string }[] | undefined;
};
/**
 * Checks that only make sense together. On an update only the fields sent are checked here; the service checks the
 * saved dish with the changes applied (checkDishPricing).
 */
export function dishPricingProblem(d: PricingDraft): { path: string; message: string } | null {
  const opts = d.options ?? [];
  if (d.pricing && d.pricing !== 'SINGLE' && d.options !== undefined && opts.length < 2) {
    return { path: 'options', message: 'Add at least two options, each with a price' };
  }
  if (d.pricing === 'SINGLE' && opts.length > 0) {
    return { path: 'options', message: 'A single-price dish has no options' };
  }
  const names = opts.map((o) => o.name.trim().toLowerCase());
  if (new Set(names).size !== names.length) {
    return { path: 'options', message: 'Each option needs its own name' };
  }
  if (d.dishType === 'BOTH') {
    if (d.pricing && d.pricing !== 'SINGLE') {
      return { path: 'dishType', message: '"Both" works with a single price (regular + special)' };
    }
    if (d.specialPriceInPaise === null) {
      return { path: 'specialPriceInPaise', message: 'Enter the special price' };
    }
  }
  if (d.availableFrom && d.availableTo && d.availableFrom > d.availableTo) {
    return { path: 'availableTo', message: 'The end date is before the start date' };
  }
  return null;
}
const refinePricing = <T extends PricingDraft>(v: T, ctx: z.RefinementCtx) => {
  const p = dishPricingProblem(v);
  if (p) ctx.addIssue({ code: 'custom', path: [p.path], message: p.message });
};

export const createDishSchema = z
  .object({
    categoryId: dishFields.categoryId,
    name: dishFields.name,
    description: dishFields.description.optional(),
    priceInPaise: dishFields.priceInPaise,
    imageUrl: dishFields.imageUrl.optional(),
    isVeg: dishFields.isVeg.default(true),
    spiceLevel: dishFields.spiceLevel.default(0),
    isAvailable: dishFields.isAvailable.default(true),
    isFeatured: dishFields.isFeatured.default(false),
    prepTimeMins: dishFields.prepTimeMins.optional(),
    pricing: dishFields.pricing.default('SINGLE'),
    dishType: dishFields.dishType.default('STANDARD'),
    typeTag: dishFields.typeTag.optional(),
    specialPriceInPaise: dishFields.specialPriceInPaise.optional(),
    availableFrom: dishFields.availableFrom.optional(),
    availableTo: dishFields.availableTo.optional(),
    topImageUrl: dishFields.topImageUrl.optional(),
    options: dishFields.options.default([]),
    comboItems: dishFields.comboItems.optional(),
  })
  .superRefine((v, ctx) => {
    refinePricing(v, ctx);
    if (v.dishType === 'BOTH' && v.specialPriceInPaise == null) {
      ctx.addIssue({
        code: 'custom',
        path: ['specialPriceInPaise'],
        message: 'Enter the special price',
      });
    }
  });
export type CreateDishInput = z.infer<typeof createDishSchema>;

export const updateDishSchema = z
  .object(dishFields)
  .partial()
  .refine(notEmpty, NOTHING)
  .superRefine(refinePricing);
export type UpdateDishInput = z.infer<typeof updateDishSchema>;

export const dishAvailabilitySchema = z.object({ isAvailable: z.boolean() });
export type DishAvailabilityInput = z.infer<typeof dishAvailabilitySchema>;

export const reorderDishesSchema = z.object({ categoryId: id, ids: idList });
export type ReorderDishesInput = z.infer<typeof reorderDishesSchema>;

export const listDishesQuerySchema = paginationQuerySchema.extend({
  categoryId: id.optional(),
  isAvailable: z.stringbool().optional(),
  isVeg: z.stringbool().optional(),
  search: searchSchema.optional(),
});
export type ListDishesQuery = z.infer<typeof listDishesQuerySchema>;

// ---------- uploads ----------

export const UPLOAD_MAX_BYTES = 2 * 1024 * 1024;
export const UPLOAD_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const UPLOAD_MAX_DIMENSION = 1200;
/** restaurantId becomes a folder name, so only cuid-like characters are allowed. */
export const uploadImageQuerySchema = z.object({
  restaurantId: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/, 'Invalid restaurant id'),
});
export type UploadImageQuery = z.infer<typeof uploadImageQuerySchema>;
