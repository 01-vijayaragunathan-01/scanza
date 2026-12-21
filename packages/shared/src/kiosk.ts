import { z } from 'zod';
import type { OrderType } from './enums';
import { MAX_LINE_QUANTITY, MAX_ORDER_LINES } from './schemas/orders';

/**
 * Self-order kiosk (SCANZAA.md Prompt 26): a tablet or touchscreen paired to one restaurant. Staff add a kiosk in the
 * dashboard and get a 6-digit pairing code; the device enters it once on {site}/kiosk and keeps a long-lived
 * httpOnly cookie. Guests then order without signing in; orders are source KIOSK and need no table.
 */

export const PAIRING_CODE_LENGTH = 6;
/** How long a pairing code works. */
export const PAIRING_TTL_MINUTES = 10;
/** The device checks in about once a minute; "online" = seen within this window. */
export const KIOSK_ONLINE_WINDOW_MS = 150_000;
export const KIOSK_MAX_PER_RESTAURANT = 20;
/** Guest idle time before a half-finished order is cleared, the warning before that, and how long the "your order
 *  number" screen stays up. */
export const KIOSK_IDLE_SECONDS = 60;
export const KIOSK_WARN_SECONDS = 10;
export const KIOSK_DONE_SECONDS = 20;

const id = z.string().trim().min(1).max(64);
const slug = z.string().trim().toLowerCase().min(1).max(100);
const kioskName = z.string().trim().min(2, 'At least 2 characters').max(40);

export const kioskParamSchema = z.object({ rid: id, id });
export const kioskRestaurantParamSchema = z.object({ rid: id });
export const publicKioskParamSchema = z.object({ slug });

export const createKioskSchema = z.object({ name: kioskName });
export type CreateKioskInput = z.infer<typeof createKioskSchema>;
export const renameKioskSchema = z.object({ name: kioskName });
export type RenameKioskInput = z.infer<typeof renameKioskSchema>;

/** POST /public/kiosk/:slug/pair */
export const pairKioskSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(new RegExp(`^\\d{${PAIRING_CODE_LENGTH}}$`), 'Enter the 6-digit code'),
});
export type PairKioskInput = z.infer<typeof pairKioskSchema>;

/** POST /public/kiosk/:slug/orders — prices are always recalculated on the server. */
export const kioskOrderSchema = z.object({
  items: z
    .array(
      z.object({
        dishId: id,
        quantity: z.number().int().min(1).max(MAX_LINE_QUANTITY),
        option: z.string().trim().min(1).max(30).optional(),
      }),
    )
    .min(1, 'Add at least one dish')
    .max(MAX_ORDER_LINES),
  orderType: z.enum(['DINE_IN', 'TAKEAWAY']),
  customerName: z.string().trim().min(1).max(40).optional(),
});
export type KioskOrderInput = z.infer<typeof kioskOrderSchema>;

// ---------- DTOs ----------

/** WAITING: pairing code not used yet. PAIRED: in use. NOT_CONNECTED: disconnected, or the code expired. */
export type KioskStatus = 'WAITING' | 'PAIRED' | 'NOT_CONNECTED';

export type KioskDto = {
  id: string;
  name: string;
  status: KioskStatus;
  /** Paired and seen in the last few minutes. */
  isOnline: boolean;
  pairingExpiresAt: string | null;
  pairedAt: string | null;
  lastSeenAt: string | null;
  createdAt: string;
};

/** The code is shown once, when it is made. */
export type KioskPairingDto = { kiosk: KioskDto; pairingCode: string; expiresAt: string };

/** GET /public/kiosk/:slug/session — what a paired kiosk needs to start. */
export type KioskSessionDto = {
  name: string;
  /** Kiosk ordering is switched on for the restaurant and it is live. */
  orderingEnabled: boolean;
  restaurant: {
    name: string;
    logoUrl: string | null;
    currency: string;
    taxPercent: number;
    pricesIncludeTax: boolean;
  };
};

export type KioskOrderResultDto = {
  orderId: string;
  /** The guest's number (the restaurant's daily counter, like every order). */
  orderNumber: number;
  orderType: OrderType;
  subtotalPaise: number;
  taxPaise: number;
  totalPaise: number;
};
