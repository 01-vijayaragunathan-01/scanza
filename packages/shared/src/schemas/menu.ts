import { z } from 'zod';
import { paginationQuerySchema, searchSchema } from './common';

const id = z.string().trim().min(1).max(64);

export const menuParamSchema = z.object({ rid: id });
export const menuItemParamSchema = z.object({ rid: id, id });

/** Max dish price: ₹1,00,000 (in paise). */
export const MAX_DISH_PRICE_PAISE = 10_000_000;
export const SPICE_LEVELS = [0, 1, 2, 3] as const;

const notEmpty = (v: object) => Object.keys(v).length > 0;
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
};

export const createDishSchema = z.object({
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
});
export type CreateDishInput = z.infer<typeof createDishSchema>;

export const updateDishSchema = z.object(dishFields).partial().refine(notEmpty, NOTHING);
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
