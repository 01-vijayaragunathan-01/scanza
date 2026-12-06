import type { LeadStatus, PlatformRole, RestaurantRole, RestaurantStatus } from './enums';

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

export type PaginationMeta = { page: number; limit: number; total: number; totalPages: number };

/** Platform user as returned by /platform/users (never includes the password hash). */
export type PlatformUserDto = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  platformRole: PlatformRole;
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  createdById: string | null;
  createdAt: string;
  updatedAt: string;
};

/** Returned once on create / reset-password. */
export type PlatformUserWithTempPassword = { user: PlatformUserDto; tempPassword: string };

export type ActivityDto = {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  restaurantId: string | null;
  meta: unknown;
  ip: string | null;
  createdAt: string;
  actor: { id: string; name: string; email: string; platformRole: PlatformRole | null };
};

export type LeadDto = {
  id: string;
  restaurantName: string;
  contactName: string;
  phone: string;
  email: string | null;
  city: string | null;
  status: LeadStatus;
  notes: string | null;
  assignedTo: { id: string; name: string; email: string };
  restaurant: { id: string; name: string; slug: string } | null;
  createdAt: string;
  updatedAt: string;
};

export type LeadAssigneeDto = { id: string; name: string; email: string };

/** POST /leads/:id/convert — pre-fill for the Add Website wizard (nothing is created). */
export type LeadConversionPrefill = {
  leadId: string;
  name: string;
  suggestedSlug: string;
  phone: string;
  address: string | null;
  owner: { name: string; email: string | null; phone: string };
};
