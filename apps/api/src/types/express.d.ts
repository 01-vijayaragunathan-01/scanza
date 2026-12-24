import type { PlatformRole, RestaurantRole } from '@scanzaa/shared';

export type AuthContext = {
  userId: string;
  platformRole: PlatformRole | null;
  /**
   * The restaurant this session is tied to (staff sign in on their restaurant's website): only that restaurant's
   * routes are allowed. null / absent = not tied (the Scanzaa team).
   */
  site?: string | null;
  /** Set by requireRestaurantRole for the :rid in the URL. */
  restaurantId?: string;
  /** The member's role in that restaurant (absent for platform admins passing through). */
  restaurantRole?: RestaurantRole;
};

declare global {
  namespace Express {
    interface Request {
      /** Set by authenticate(). */
      auth?: AuthContext;
      /** Set by the kioskDevice middleware on /public/kiosk/:slug routes (Prompt 26). */
      kiosk?: { id: string; name: string; restaurantId: string };
    }
  }
}
