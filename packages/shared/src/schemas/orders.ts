import { z } from 'zod';
import { OrderItemStatus, OrderSource, OrderStatus, OrderType } from '../enums';
import { paginationQuerySchema, phoneSchema } from './common';

const id = z.string().trim().min(1).max(64);

export const orderParamSchema = z.object({ rid: id });
export const orderItemParamSchema = z.object({ rid: id, id });

export const MAX_ORDER_LINES = 50;
export const MAX_LINE_QUANTITY = 50;

const orderLineSchema = z.object({
  dishId: id,
  quantity: z.number().int().min(1).max(MAX_LINE_QUANTITY),
  /** The chosen option's name ("Half", "Gravy", "Special"), for dishes with choices (Prompt 30). */
  option: z.string().trim().min(1).max(30).optional(),
  note: z.string().trim().max(200).optional(),
});

const orderBase = {
  items: z.array(orderLineSchema).min(1, 'Add at least one dish').max(MAX_ORDER_LINES),
  customerName: z.string().trim().min(1).max(60).optional(),
  customerPhone: phoneSchema.optional(),
  note: z.string().trim().max(300).optional(),
};

/** POST /public/tables/:qrToken/orders */
export const createPublicOrderSchema = z.object(orderBase);
export type CreatePublicOrderInput = z.infer<typeof createPublicOrderSchema>;

/** POST /restaurants/:rid/orders (waiter mode) */
export const createStaffOrderSchema = z.object({ tableId: id, ...orderBase });
export type CreateStaffOrderInput = z.infer<typeof createStaffOrderSchema>;

export const updateOrderStatusSchema = z
  .object({ status: z.enum(OrderStatus), reason: z.string().trim().min(3).max(200).optional() })
  .refine((v) => v.status !== 'CANCELLED' || v.reason, {
    message: 'Give a reason for cancelling',
    path: ['reason'],
  });
export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusSchema>;

/** PATCH …/orders/:id/waiter — null takes the order off everyone's list (back to "unassigned"). */
export const assignWaiterSchema = z.object({ waiterId: id.nullable() });
export type AssignWaiterInput = z.infer<typeof assignWaiterSchema>;

export const updateOrderItemStatusSchema = z.object({ status: z.enum(OrderItemStatus) });
export type UpdateOrderItemStatusInput = z.infer<typeof updateOrderItemStatusSchema>;

const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

export const listOrdersQuerySchema = paginationQuerySchema.extend({
  status: z.enum(OrderStatus).optional(),
  source: z.enum(OrderSource).optional(),
  orderType: z.enum(OrderType).optional(),
  waiterId: id.optional(),
  tableId: id.optional(),
  sessionId: id.optional(),
  /** IST calendar day of the order. */
  date: ymd.optional(),
  from: z.iso.datetime({ offset: true }).optional(),
  to: z.iso.datetime({ offset: true }).optional(),
  /** Shortcut: PLACED, ACCEPTED, PREPARING, READY. */
  active: z.stringbool().optional(),
  sort: z.enum(['asc', 'desc']).default('desc'),
});
export type ListOrdersQuery = z.infer<typeof listOrdersQuerySchema>;

/** GET /public/sessions/:id/orders?qrToken= — the table's token proves the caller is at that table. */
export const publicSessionParamSchema = z.object({ id });
export const publicSessionQuerySchema = z.object({
  qrToken: z.string().regex(/^[A-Za-z0-9_-]{8,32}$/, 'Invalid QR code'),
});
export type PublicSessionQuery = z.infer<typeof publicSessionQuerySchema>;
