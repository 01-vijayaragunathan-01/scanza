import type { ComboItemDto, DishOptionDto, DishPricing, DishType } from './dishes';
import type { OfferRule } from './offers';
import type {
  LeadStatus,
  OrderItemStatus,
  OrderingChannels,
  OrderSource,
  OrderStatus,
  OrderType,
  PlatformRole,
  RestaurantRole,
  RestaurantStatus,
  Role,
} from './enums';
import type { ComplianceSummary } from './billing';
import type { ContrastWarning, TenantTheme } from './theme';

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
  /**
   * The restaurant this session belongs to: staff sign in on their restaurant's website and stay there.
   * null for the Scanzaa team (signed in on the app).
   */
  site: { restaurantId: string; slug: string; name: string } | null;
};

/** GET /public/restaurants/:slug/staff — branding for the staff sign-in page (drafts too). */
export type StaffSiteDto = { name: string; slug: string; logoUrl: string | null };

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
  /** null when the restaurant was permanently deleted (or the action has no restaurant). */
  restaurantName: string | null;
  /** Role at the time; for older records, the person's role now. */
  actorRole: Role | null;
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
  /** Where its website request is (Prompt 35); null when there is none. */
  requestStage: 'DRAFT' | 'SUBMITTED' | 'IN_SETUP' | 'LIVE' | null;
};

/** GET /platform/overview — dashboard counts. Sales executives get their own restaurants/leads and no platform totals. */
export type PlatformOverviewDto = {
  /** Website requests by stage (Prompt 35); sales executives: their own. */
  requests: Record<'DRAFT' | 'SUBMITTED' | 'IN_SETUP' | 'LIVE', number>;
  restaurants: { total: number; byStatus: Record<RestaurantStatus, number> };
  leads: { total: number; byStatus: Record<LeadStatus, number> };
  /** Orders placed since 00:00 IST across every restaurant, cancelled excluded. null for sales executives. */
  ordersToday: number | null;
  /** Active platform accounts. null for sales executives. */
  team: { superAdmins: number; admins: number; salesExecutives: number } | null;
  generatedAt: string;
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
  /** From the Sales Executive's website request (Prompt 35), when there is one. */
  ordering?: { qr: boolean; waiter: boolean; kiosk: boolean };
};

export type RestaurantSummaryDto = OrderingChannels & {
  id: string;
  name: string;
  slug: string;
  status: RestaurantStatus;
  address: string | null;
  phone: string | null;
  logoUrl: string | null;
  currency: string;
  taxPercent: number;
  /** Menu prices already include GST (billing settings, Prompt 24: order totals follow it). */
  pricesIncludeTax: boolean;
  /** Public site address, from TENANT_URL_TEMPLATE. */
  siteUrl: string;
  counts: { tables: number; dishes: number; staff: number };
  /** GSTIN / FSSAI verification (Prompt 23); null when billing settings were never saved. */
  compliance: ComplianceSummary | null;
  createdAt: string;
  updatedAt: string;
};

export type RestaurantDetailDto = RestaurantSummaryDto & {
  theme: TenantTheme;
  leadId: string | null;
  createdById: string;
};

export type CreateRestaurantResult = {
  restaurant: RestaurantDetailDto;
  owner: { id: string; name: string; email: string; isNewUser: boolean };
  /** Only when a new owner account was created — shown once. */
  tempPassword: string | null;
  /** Manager / Cashier accounts made with the website (2026-12-24); tempPassword shown once for new accounts. */
  staff: {
    name: string;
    email: string;
    role: RestaurantRole;
    isNewUser: boolean;
    tempPassword: string | null;
  }[];
  warnings: ContrastWarning[];
};

export type ThemeUpdateResult = { restaurant: RestaurantDetailDto; warnings: ContrastWarning[] };

export type SlugCheckResult = {
  slug: string;
  available: boolean;
  reason: 'invalid' | 'reserved' | 'taken' | null;
  siteUrl: string | null;
};

/** GET /public/restaurants/:slug — what a customer's browser may see. */
export type PublicRestaurantDto = OrderingChannels & {
  name: string;
  slug: string;
  address: string | null;
  phone: string | null;
  logoUrl: string | null;
  currency: string;
  pricesIncludeTax: boolean;
  taxPercent: number;
  theme: TenantTheme;
  /** Average of the guests' feedback (Prompt 34 hub); null until someone has rated. Real data only. */
  rating: { average: number; count: number } | null;
};

/** A restaurant membership + its user. `id` is the membership id (memberId in URLs). */
export type StaffMemberDto = {
  id: string;
  userId: string;
  name: string;
  email: string;
  phone: string | null;
  role: RestaurantRole;
  isActive: boolean;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  joinedAt: string;
};

/** POST /restaurants/:rid/staff/:memberId/reset-password: a new temporary password, shown once. */
export type StaffPasswordResetResult = { member: StaffMemberDto; tempPassword: string };

export type CreateStaffResult = {
  member: StaffMemberDto;
  isNewUser: boolean;
  /** Only for a new account — shown once. */
  tempPassword: string | null;
};

/** GET /restaurants/:rid/staff/:memberId/stats */
export type StaffStatsDto = {
  memberId: string;
  userId: string;
  range: 'today' | '7d' | '30d';
  /** Range start (start of the IST day) and now, ISO. */
  from: string;
  to: string;
  /** Orders this person took (waiter orders), excluding cancelled. */
  ordersTaken: number;
  ordersCancelled: number;
  /** Total of the non-cancelled orders they took, in paise. */
  takenValuePaise: number;
  /** Orders this person marked SERVED in the range. */
  ordersServed: number;
  /** Average minutes from PLACED to SERVED for those orders; null when none. */
  avgServeMinutes: number | null;
};

// ---------- menu (Prompt 8) ----------

export type MenuCategoryDto = {
  id: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
  dishCount: number;
};

export type DishDto = {
  id: string;
  categoryId: string;
  name: string;
  description: string | null;
  priceInPaise: number;
  imageUrl: string | null;
  isVeg: boolean;
  spiceLevel: number;
  isAvailable: boolean;
  isFeatured: boolean;
  prepTimeMins: number | null;
  sortOrder: number;
  /** Prompt 30 — see dishes.ts. */
  pricing: DishPricing;
  dishType: DishType;
  typeTag: string | null;
  specialPriceInPaise: number | null;
  /** YYYY-MM-DD (IST), special / seasonal dishes only. */
  availableFrom: string | null;
  availableTo: string | null;
  topImageUrl: string | null;
  options: DishOptionDto[];
  /** A combo / value meal: what is in it (Prompt 31). null = an ordinary dish. */
  comboItems: ComboItemDto[] | null;
};

/** GET /public/restaurants/:slug/menu — sold-out dishes are included with isAvailable = false. */
export type PublicMenuDishDto = Omit<DishDto, 'categoryId' | 'sortOrder'>;
export type PublicMenuCategoryDto = { id: string; name: string; dishes: PublicMenuDishDto[] };
/** `offers`: those that may run (not paused, not ended); screens check the day and time (Prompt 31). */
export type PublicMenuDto = { categories: PublicMenuCategoryDto[]; offers: OfferRule[] };

export type UploadedImageDto = { url: string; width: number; height: number; bytes: number };

// ---------- tables (Prompt 9) ----------

export type TableDto = {
  id: string;
  label: string;
  seats: number;
  isActive: boolean;
  qrToken: string;
  /** What the QR encodes: {tenant site}/t/{qrToken}. */
  qrUrl: string;
  openSession: { id: string; openedAt: string } | null;
};

export type BulkCreateTablesResult = { created: TableDto[]; skipped: string[] };

/** GET /public/tables/:qrToken — what the tenant site needs after a scan. */
export type PublicTableDto = {
  restaurant: PublicRestaurantDto;
  table: { id: string; label: string };
  /** Open session (created on scan only when the restaurant takes QR orders). */
  openSessionId: string | null;
};

// ---------- orders (Prompt 10) ----------

export type OrderItemDto = {
  id: string;
  dishId: string;
  name: string;
  pricePaise: number;
  quantity: number;
  note: string | null;
  status: OrderItemStatus;
  lineTotalPaise: number;
};

export type OrderDto = {
  id: string;
  orderNumber: number;
  /** IST calendar day, YYYY-MM-DD. */
  orderDate: string;
  status: OrderStatus;
  source: OrderSource;
  /** Dine in / takeaway (Prompt 22). */
  orderType: OrderType;
  /** null for orders without a table: kiosk, takeaway, counter (Prompt 22). */
  sessionId: string | null;
  table: { id: string; label: string } | null;
  waiter: { id: string; name: string } | null;
  servedBy: { id: string; name: string } | null;
  customerName: string | null;
  customerPhone: string | null;
  note: string | null;
  subtotalPaise: number;
  taxPaise: number;
  totalPaise: number;
  cancelReason: string | null;
  items: OrderItemDto[];
  createdAt: string;
  updatedAt: string;
  servedAt: string | null;
};

/** What customers see: no phone numbers or staff names. */
export type PublicOrderDto = Omit<OrderDto, 'customerPhone' | 'waiter' | 'servedBy' | 'source'>;

export type BillTotals = { subtotalPaise: number; taxPaise: number; totalPaise: number };

export type PublicSessionOrdersDto = {
  sessionId: string;
  table: { label: string };
  isOpen: boolean;
  orders: PublicOrderDto[];
  /** Excludes cancelled orders. */
  totals: BillTotals;
};

/** POST …/tables/:id/close-session */
export type BillSummaryDto = {
  sessionId: string;
  table: { id: string; label: string };
  openedAt: string;
  closedAt: string;
  /** Orders on the bill (cancelled ones excluded), now COMPLETED. */
  orders: OrderDto[];
  cancelledCount: number;
  totals: BillTotals;
};

export type CallWaiterResult = { tableLabel: string; calledAt: string };

// ---------- analytics (Prompt 17) ----------

export type TopDishDto = {
  dishId: string;
  name: string;
  /** Units ordered in the range (cancelled orders excluded). */
  quantity: number;
  revenuePaise: number;
};

/** GET /restaurants/:rid/analytics/summary — the restaurant Overview. */
export type RestaurantAnalyticsDto = {
  range: 'today' | '7d' | '30d';
  /** Range start (00:00 IST) and now, ISO. */
  from: string;
  to: string;
  /** Orders placed in the range, cancelled ones excluded (in-progress orders count). */
  orders: number;
  cancelledOrders: number;
  /** Total of those orders incl. tax, in paise. */
  revenuePaise: number;
  avgOrderPaise: number | null;
  /** Right now, regardless of range: orders not yet served (PLACED…READY). */
  activeOrders: number;
  /** Right now: active tables and how many have an open session. */
  tables: { total: number; occupied: number };
  topDishes: TopDishDto[];
  generatedAt: string;
};
