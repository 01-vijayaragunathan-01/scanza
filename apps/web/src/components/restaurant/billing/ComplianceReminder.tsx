'use client';

import { AlertTriangle } from 'lucide-react';
import Link from 'next/link';
import { fssaiDaysLeft, type RestaurantBillingDto } from '@scanzaa/shared';

/**
 * Nudges the owner (Prompt 23): FSSAI number missing, licence expiring within 30 days or expired, or the numbers
 * rejected by the Scanzaa team. Renders nothing when all is well.
 */
export function ComplianceReminder({
  billing: b,
  showLink = true,
}: {
  billing: RestaurantBillingDto;
  showLink?: boolean;
}) {
  const days = fssaiDaysLeft(b.fssaiExpiresOn);
  let message: string | null = null;
  if (b.complianceStatus === 'REJECTED' && (b.gstin || b.fssaiNumber)) {
    message = `The Scanzaa team couldn’t verify your GSTIN / FSSAI number${
      b.complianceNote ? `: ${b.complianceNote}` : '.'
    } Please check and correct them.`;
  } else if (!b.fssaiNumber) {
    message = 'Add your FSSAI number: it is required on every food bill.';
  } else if (days !== null && days < 0) {
    message = `Your FSSAI licence expired on ${b.fssaiExpiresOn}. Renew it and update the date.`;
  } else if (days !== null && days <= 30) {
    message = `Your FSSAI licence expires in ${days === 0 ? 'less than a day' : `${days} day${days === 1 ? '' : 's'}`} (${b.fssaiExpiresOn}). Renew it soon.`;
  } else if (b.restaurant.taxPercent > 0 && !b.gstin) {
    message = `You charge ${b.restaurant.taxPercent}% GST but haven’t added your GSTIN yet.`;
  }
  if (!message) return null;
  return (
    <div
      role="status"
      className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200"
    >
      <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden />
      <p className="flex-1">
        {message}
        {showLink && (
          <>
            {' '}
            <Link
              href={`/r/${b.restaurantId}/billing/settings`}
              className="font-semibold underline"
            >
              Billing settings
            </Link>
          </>
        )}
      </p>
    </div>
  );
}
