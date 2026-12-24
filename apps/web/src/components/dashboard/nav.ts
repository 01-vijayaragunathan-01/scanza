import {
  BadgePercent,
  BarChart3,
  ChefHat,
  ClipboardList,
  FileCheck2,
  Globe,
  ReceiptText,
  History,
  Inbox,
  LayoutDashboard,
  LayoutGrid,
  ListChecks,
  MessageSquareText,
  QrCode,
  Settings,
  Store,
  Tablet,
  Target,
  UsersRound,
  UtensilsCrossed,
  type LucideIcon,
} from 'lucide-react';
import {
  canAny,
  Permission,
  type AuthMe,
  type PlatformRole,
  type RestaurantRole,
  type Role,
} from '@scanzaa/shared';

/**
 * Dashboard navigation (SCANZAA.md Prompt 14). Visibility comes from the Part 5 permission matrix in
 * @scanzaa/shared, the same one the API enforces. Used by the client shell (links) and by server pages
 * (403 for a section the user can't open). Pages for each section arrive in Prompts 15, 17 and 19.
 */
export type NavItem = {
  key: string;
  label: string;
  /** Path below the scope's base ('' = the base itself), e.g. 'waiter/orders'. */
  segment: string;
  icon: LucideIcon;
  /** Shown only if one of the user's roles has this permission. */
  permission?: Permission;
  /** Shown only to these roles (narrower than the permission, e.g. a waiter's own list). */
  onlyFor?: readonly Role[];
  /** Hidden from these roles (they have a dedicated screen instead). */
  notFor?: readonly Role[];
};

const PLATFORM_TEAM: readonly PlatformRole[] = ['SUPER_ADMIN', 'ADMIN', 'SALES_EXECUTIVE'];

export const platformNav: readonly NavItem[] = [
  { key: 'overview', label: 'Overview', segment: '', icon: LayoutDashboard },
  // Admins see every restaurant; sales execs see the ones from their own leads (API filters).
  {
    key: 'restaurants',
    label: 'Restaurants',
    segment: 'restaurants',
    icon: Store,
    onlyFor: PLATFORM_TEAM,
  },
  {
    key: 'leads',
    label: 'Leads',
    segment: 'leads',
    icon: Target,
    permission: Permission.LEADS_MANAGE,
  },
  {
    key: 'requests',
    label: 'Website requests',
    segment: 'requests',
    icon: Inbox,
    permission: Permission.RESTAURANT_CREATE_DELETE,
  },
  {
    key: 'team',
    label: 'Admins & sales',
    segment: 'team',
    icon: UsersRound,
    permission: Permission.PLATFORM_USERS_MANAGE,
  },
  {
    key: 'insights',
    label: 'Insights',
    segment: 'insights',
    icon: BarChart3,
    permission: Permission.INSIGHTS_VIEW,
  },
  {
    key: 'activity',
    label: 'Activity log',
    segment: 'activity',
    icon: History,
    permission: Permission.ACTIVITY_VIEW,
  },
];

export const restaurantNav: readonly NavItem[] = [
  {
    key: 'overview',
    label: 'Overview',
    segment: '',
    icon: LayoutDashboard,
    permission: Permission.MENU_MANAGE,
  },
  {
    key: 'billing',
    label: 'Billing',
    segment: 'billing',
    icon: ReceiptText,
    permission: Permission.BILLING_MANAGE,
  },
  {
    key: 'orders',
    label: 'Live orders',
    segment: 'orders',
    icon: ClipboardList,
    permission: Permission.ORDER_VIEW,
    notFor: ['WAITER', 'CHEF'],
  },
  {
    key: 'waiter',
    label: 'Tables',
    segment: 'waiter',
    icon: LayoutGrid,
    permission: Permission.ORDER_TAKE,
  },
  {
    key: 'my-orders',
    label: 'My orders',
    segment: 'waiter/orders',
    icon: ListChecks,
    permission: Permission.ORDER_MARK_SERVED,
    onlyFor: ['WAITER'],
  },
  {
    key: 'kitchen',
    label: 'Kitchen',
    segment: 'kitchen',
    icon: ChefHat,
    permission: Permission.ORDER_ITEM_STATUS,
  },
  {
    key: 'menu',
    label: 'Menu',
    segment: 'menu',
    icon: UtensilsCrossed,
    permission: Permission.MENU_MANAGE,
  },
  {
    key: 'tables',
    label: 'Tables & QR',
    segment: 'tables',
    icon: QrCode,
    permission: Permission.TABLES_MANAGE,
  },
  {
    key: 'feedback',
    label: 'Feedback',
    segment: 'feedback',
    icon: MessageSquareText,
    permission: Permission.FEEDBACK_VIEW,
  },
  {
    key: 'offers',
    label: 'Offers',
    segment: 'offers',
    icon: BadgePercent,
    permission: Permission.OFFERS_MANAGE,
  },
  {
    key: 'kiosks',
    label: 'Kiosks',
    segment: 'kiosks',
    icon: Tablet,
    permission: Permission.KIOSK_MANAGE,
  },
  {
    key: 'staff',
    label: 'Staff',
    segment: 'staff',
    icon: UsersRound,
    permission: Permission.STAFF_CREW_MANAGE,
  },
  {
    key: 'website',
    label: 'Website',
    segment: 'website',
    icon: Globe,
    permission: Permission.RESTAURANT_THEME_EDIT,
  },
  {
    key: 'billing-settings',
    label: 'Billing settings',
    segment: 'billing/settings',
    icon: FileCheck2,
    permission: Permission.BILLING_SETTINGS,
  },
  {
    key: 'settings',
    label: 'Settings',
    segment: 'settings',
    icon: Settings,
    permission: Permission.RESTAURANT_THEME_EDIT,
  },
];

/** Sidebar collapsed/expanded, remembered per browser; the server layout reads it so the first paint is right. */
export const SIDEBAR_COOKIE = 'scanzaa_sidebar';

type MaybeRole = Role | null | undefined;

export function canSee(item: NavItem, roles: readonly MaybeRole[]): boolean {
  const has = (list: readonly Role[]) => roles.some((r) => r != null && list.includes(r));
  if (item.permission && !canAny(roles, item.permission)) return false;
  if (item.onlyFor && !has(item.onlyFor)) return false;
  if (item.notFor && has(item.notFor)) return false;
  return true;
}

export const visibleItems = (items: readonly NavItem[], roles: readonly MaybeRole[]) =>
  items.filter((item) => canSee(item, roles));

/** The nav item a path below the base belongs to (longest segment match), e.g. ['menu', 'new'] → Menu. */
export function itemForSegments(
  items: readonly NavItem[],
  segments: readonly string[],
): NavItem | undefined {
  const path = segments.join('/');
  return [...items]
    .filter((i) =>
      i.segment === '' ? path === '' : path === i.segment || path.startsWith(`${i.segment}/`),
    )
    .sort((a, b) => b.segment.length - a.segment.length)[0];
}

export const PLATFORM_ADMIN_ROLES: readonly PlatformRole[] = ['SUPER_ADMIN', 'ADMIN'];

/**
 * The user's standing in a restaurant: their member role, or platform-admin access (the API's
 * requireRestaurantRole lets SUPER_ADMIN / ADMIN into any restaurant). null = no access.
 */
export function restaurantAccess(
  me: AuthMe,
  restaurantId: string,
): { role: RestaurantRole | null; restaurantName: string | null; roles: MaybeRole[] } | null {
  // Signed in on a restaurant's website: only that restaurant (the API refuses the others too).
  if (me.site && me.site.restaurantId !== restaurantId) return null;
  const membership = me.memberships.find((m) => m.restaurantId === restaurantId);
  const isAdmin = me.platformRole != null && PLATFORM_ADMIN_ROLES.includes(me.platformRole);
  if (!membership && !isAdmin) return null;
  return {
    role: membership?.role ?? null,
    restaurantName: membership?.restaurantName ?? null,
    roles: [me.platformRole, membership?.role],
  };
}
