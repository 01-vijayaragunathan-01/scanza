import type {
  LeadStatus,
  OrderingChannels,
  PlatformRole,
  RequestStage,
  RestaurantStatus,
} from '@scanzaa/shared';
import type { BadgeProps } from '@/components/ui/Badge';

type Tone = NonNullable<BadgeProps['tone']>;

export const restaurantStatusMeta: Record<RestaurantStatus, { label: string; tone: Tone }> = {
  ACTIVE: { label: 'Live', tone: 'success' },
  DRAFT: { label: 'Draft', tone: 'neutral' },
  SUSPENDED: { label: 'Suspended', tone: 'danger' },
};

/** "QR + Waiter + Kiosk" — which ordering channels a restaurant has on (Prompt 21). */
export function orderingChannelsLabel(c: OrderingChannels): string {
  const on = [
    c.qrOrdering && 'QR',
    c.waiterOrdering && 'Waiter',
    c.kioskOrdering && 'Kiosk',
  ].filter(Boolean);
  return on.length === 1 ? `${on[0]} only` : on.join(' + ');
}

/** Website request stages (Prompt 35). */
export const requestStageMeta: Record<RequestStage, { label: string; tone: Tone; hint: string }> = {
  DRAFT: { label: 'Draft', tone: 'neutral', hint: 'Not sent to the Scanzaa team yet' },
  SUBMITTED: {
    label: 'Waiting on the team',
    tone: 'warning',
    hint: 'Sent; the team will pick it up',
  },
  IN_SETUP: { label: 'In setup', tone: 'info', hint: 'The team is building the website' },
  LIVE: { label: 'Live', tone: 'success', hint: 'The website is published' },
};

export const LEAD_STATUSES: readonly LeadStatus[] = ['NEW', 'CONTACTED', 'DEMO', 'WON', 'LOST'];

export const leadStatusMeta: Record<LeadStatus, { label: string; tone: Tone; hint: string }> = {
  NEW: { label: 'New', tone: 'info', hint: 'Not contacted yet' },
  CONTACTED: { label: 'Contacted', tone: 'brand', hint: 'First call done' },
  DEMO: { label: 'Demo', tone: 'warning', hint: 'Demo booked or given' },
  WON: { label: 'Won', tone: 'success', hint: 'Signed up' },
  LOST: { label: 'Lost', tone: 'neutral', hint: 'Not going ahead' },
};

export const platformRoleTone: Record<PlatformRole, Tone> = {
  SUPER_ADMIN: 'brand',
  ADMIN: 'info',
  SALES_EXECUTIVE: 'warning',
};

/** Activity filter groups: the API matches `action` by prefix ("lead" → lead.create, lead.update…). */
export const ACTION_GROUPS: readonly { value: string; label: string }[] = [
  { value: 'auth', label: 'Sign-ins and passwords' },
  { value: 'user', label: 'Platform team' },
  { value: 'lead', label: 'Leads' },
  { value: 'restaurant', label: 'Restaurants' },
  { value: 'staff', label: 'Restaurant staff' },
  { value: 'category', label: 'Menu categories' },
  { value: 'dish', label: 'Dishes' },
  { value: 'table', label: 'Tables and QR codes' },
  { value: 'order', label: 'Orders' },
  { value: 'orderItem', label: 'Order items' },
  { value: 'session', label: 'Table sessions' },
  { value: 'bill', label: 'Bills' },
  { value: 'billing', label: 'Billing settings' },
  { value: 'kiosk', label: 'Kiosks' },
  { value: 'upload', label: 'Uploads' },
];

const ACTION_LABELS: Record<string, string> = {
  'auth.login': 'Signed in',
  'auth.logout': 'Signed out',
  'auth.changePassword': 'Changed their password',
  'auth.refreshReuse': 'Reused an old session (signed out everywhere)',
  'user.create': 'Added a team member',
  'user.update': 'Updated a team member',
  'user.resetPassword': 'Reset a team member’s password',
  'user.delete': 'Removed a team member',
  'lead.create': 'Added a lead',
  'lead.update': 'Updated a lead',
  'lead.convert': 'Started a website from a lead',
  'lead.request.save': 'Updated a website request',
  'lead.request.submit': 'Sent a website request to the team',
  'lead.request.start': 'Started setting up a requested website',
  'lead.note': 'Wrote a note on a lead',
  'lead.file': 'Added a file to a website request',
  'restaurant.create': 'Created a restaurant',
  'restaurant.update': 'Updated restaurant details',
  'restaurant.theme': 'Changed the website or theme',
  'restaurant.status': 'Changed restaurant status',
  'restaurant.delete': 'Deleted a restaurant',
  'restaurant.hardDelete': 'Permanently deleted a restaurant',
  'staff.create': 'Added staff',
  'staff.update': 'Updated staff',
  'staff.deactivate': 'Deactivated staff',
  'staff.resetPassword': 'Reset a staff member’s password',
  'category.create': 'Added a menu category',
  'category.update': 'Updated a menu category',
  'category.delete': 'Deleted a menu category',
  'category.reorder': 'Reordered menu categories',
  'dish.create': 'Added a dish',
  'dish.update': 'Updated a dish',
  'dish.delete': 'Deleted a dish',
  'dish.reorder': 'Reordered dishes',
  'dish.availability': 'Changed dish availability',
  'table.create': 'Added a table',
  'table.bulkCreate': 'Added tables',
  'table.update': 'Updated a table',
  'table.delete': 'Deleted a table',
  'table.regenerateQr': 'Regenerated a QR code',
  'order.create': 'Took an order',
  'order.status': 'Changed an order’s status',
  'order.reassign': 'Gave an order to another waiter',
  'orderItem.status': 'Changed an item’s status',
  'session.close': 'Closed a table session',
  'bill.create': 'Created a bill',
  'bill.quick': 'Made a quick bill',
  'bill.item.add': 'Added an item to a bill',
  'bill.item.remove': 'Removed an item from a bill',
  'bill.discount': 'Gave a discount',
  'bill.discount.clear': 'Removed a discount',
  'bill.print': 'Printed a bill',
  'bill.pay': 'Marked a bill paid',
  'bill.void': 'Voided a bill',
  'billing.update': 'Changed billing settings',
  'billing.verify': 'Verified GSTIN / FSSAI',
  'billing.reject': 'Rejected GSTIN / FSSAI',
  'kiosk.create': 'Added a kiosk',
  'kiosk.update': 'Renamed a kiosk',
  'kiosk.pairingCode': 'Made a kiosk pairing code',
  'kiosk.disconnect': 'Disconnected a kiosk',
  'kiosk.delete': 'Removed a kiosk',
  'upload.image': 'Uploaded an image',
  'upload.document': 'Uploaded a document',
};

/** Human label for an activity action; unknown actions show as-is. */
export const actionLabel = (action: string) => ACTION_LABELS[action] ?? action;
