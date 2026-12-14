import { QrCode } from 'lucide-react';
import type { OrderingChannels } from '@scanzaa/shared';
import { cn } from '@/lib/cn';

/** Browse mode (site opened without a table QR): how to order. */
export function ScanNotice({
  channels,
  className,
}: {
  channels: OrderingChannels;
  className?: string;
}) {
  return (
    <p
      className={cn(
        'flex items-center gap-3 rounded-(--t-card-radius) border border-(--t-line) bg-(--t-surface) px-4 py-3 text-sm',
        className,
      )}
    >
      <QrCode className="size-5 shrink-0 text-(--t-primary-text)" aria-hidden />
      {channels.qrOrdering
        ? 'Scan the QR on your table to order.'
        : channels.waiterOrdering
          ? 'At the restaurant? Scan the QR code on your table to call a waiter.'
          : 'At the restaurant? Order at the self-order kiosk.'}
    </p>
  );
}
