import type { PlatformRole, RestaurantRole, RestaurantStatus } from './enums';

/** GET /auth/me response (also returned by POST /auth/login). */
export type AuthMembership = {
  restaurantId: string;
  restaurantName: string;
  slug: string;
  status: RestaurantStatus;
  role: RestaurantRole;
};

export type AuthMe = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  platformRole: PlatformRole | null;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  memberships: AuthMembership[];
};
