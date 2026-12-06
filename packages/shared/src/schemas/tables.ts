import { z } from 'zod';
import { paginationQuerySchema, searchSchema } from './common';

const id = z.string().trim().min(1).max(64);

export const tableParamSchema = z.object({ rid: id });
export const tableItemParamSchema = z.object({ rid: id, id });

/** "T1", "Rooftop 3", "Patio-2". Unique per restaurant, case-insensitive. */
export const tableLabelSchema = z
  .string()
  .trim()
  .min(1, 'Enter a label')
  .max(20, 'At most 20 characters')
  .regex(/^[\p{L}\p{N}][\p{L}\p{N} _#./-]*$/u, 'Use letters, numbers, spaces and - _ # . /');

export const tableSeatsSchema = z.number().int().min(1).max(50);

export const createTableSchema = z.object({
  label: tableLabelSchema,
  seats: tableSeatsSchema.default(4),
  isActive: z.boolean().default(true),
});
export type CreateTableInput = z.infer<typeof createTableSchema>;

export const updateTableSchema = z
  .object({ label: tableLabelSchema, seats: tableSeatsSchema, isActive: z.boolean() })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });
export type UpdateTableInput = z.infer<typeof updateTableSchema>;

/** Max tables per bulk call. */
export const BULK_TABLES_MAX = 100;

/** { prefix: "T", from: 1, to: 20 } → T1…T20. Labels that already exist are skipped. */
export const bulkCreateTablesSchema = z
  .object({
    /** Not trimmed, so "Table " gives "Table 1". */
    prefix: z
      .string()
      .max(10)
      .regex(/^(?! )[\p{L}\p{N} _#./-]*$/u, 'Use letters, numbers, spaces and - _ # . /')
      .default('T'),
    from: z.number().int().min(0).max(9999),
    to: z.number().int().min(0).max(9999),
    seats: tableSeatsSchema.default(4),
  })
  .refine((v) => v.to >= v.from, { message: '"to" must be ≥ "from"', path: ['to'] })
  .refine((v) => v.to - v.from < BULK_TABLES_MAX, {
    message: `At most ${BULK_TABLES_MAX} tables at once`,
    path: ['to'],
  });
export type BulkCreateTablesInput = z.infer<typeof bulkCreateTablesSchema>;

/** Tables come back in natural label order (T2 before T10); default limit 100 so one page usually holds them all. */
export const listTablesQuerySchema = paginationQuerySchema.extend({
  limit: z.coerce.number().int().min(1).max(100).default(100),
  isActive: z.stringbool().optional(),
  search: searchSchema.optional(),
});
export type ListTablesQuery = z.infer<typeof listTablesQuerySchema>;

/** ?download=true adds Content-Disposition: attachment. */
export const tableQrQuerySchema = z.object({ download: z.stringbool().optional() });
export type TableQrQuery = z.infer<typeof tableQrQuerySchema>;

/** ?ids=a,b,c limits the sheet to those tables; default = every active table. */
export const qrSheetQuerySchema = z.object({
  ids: z
    .string()
    .max(10_000)
    .transform((v) =>
      v
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    )
    .pipe(z.array(id).min(1).max(500))
    .optional(),
});
export type QrSheetQuery = z.infer<typeof qrSheetQuerySchema>;

/** nanoid(12) — accept 8–32 url-safe chars so the format can change later. */
export const qrTokenParamSchema = z.object({
  qrToken: z.string().regex(/^[A-Za-z0-9_-]{8,32}$/, 'Invalid QR code'),
});
