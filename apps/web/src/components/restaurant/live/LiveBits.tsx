'use client';

import { Bell, BellOff } from 'lucide-react';
import type { OrderItemStatus } from '@scanzaa/shared';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { elapsedLabel, minutesSince } from './useLiveOrders';

/** "Live" / "Reconnecting…" (socket.io reconnects by itself; this only shows it). */
export function LiveBadge({ connected, dark }: { connected: boolean; dark?: boolean }) {
  return (
    <span
      role="status"
      className={cn(
        'inline-flex h-8 items-center gap-2 rounded-full px-3 text-xs font-medium',
        dark
          ? connected
            ? 'bg-emerald-500/15 text-emerald-300'
            : 'bg-amber-500/20 text-amber-200'
          : connected
            ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'
            : 'bg-amber-50 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200',
      )}
    >
      <span
        aria-hidden
        className={cn(
          'size-2 rounded-full',
          connected ? 'bg-emerald-500 motion-safe:animate-pulse' : 'bg-amber-500',
        )}
      />
      {connected ? 'Live' : 'Reconnecting…'}
    </span>
  );
}

/** "Enable sound" until the browser allows it, then a toggle. */
export function SoundToggle({
  soundOn,
  soundWanted,
  setSound,
  className,
}: {
  soundOn: boolean;
  soundWanted: boolean;
  setSound: (on: boolean) => void;
  className?: string;
}) {
  if (!soundOn) {
    return (
      <Button
        size="sm"
        className={className}
        leftIcon={<Bell />}
        onClick={() => setSound(true)}
        title={soundWanted ? 'Tap to switch alert sounds back on' : undefined}
      >
        Enable sound
      </Button>
    );
  }
  return (
    <Button
      size="sm"
      variant="outline"
      className={className}
      leftIcon={<BellOff />}
      onClick={() => setSound(false)}
    >
      Mute
    </Button>
  );
}

/** Time since the order came in: amber after 10 min, red after 20 (kitchen rule). */
export function Elapsed({
  since,
  now,
  dark,
  className,
}: {
  since: string;
  now: number;
  dark?: boolean;
  className?: string;
}) {
  const mins = minutesSince(since, now);
  const tone =
    mins > 20
      ? dark
        ? 'bg-red-500/20 text-red-200'
        : 'bg-red-50 text-red-800 dark:bg-red-500/15 dark:text-red-300'
      : mins > 10
        ? dark
          ? 'bg-amber-500/20 text-amber-200'
          : 'bg-amber-50 text-amber-900 dark:bg-amber-500/15 dark:text-amber-200'
        : dark
          ? 'bg-slate-700/60 text-slate-200'
          : 'bg-surface text-muted';
  return (
    <time
      dateTime={since}
      className={cn(
        'inline-flex h-6 shrink-0 items-center rounded-full px-2 text-xs font-semibold tabular-nums',
        tone,
        className,
      )}
      title={
        mins > 20 ? 'Waiting over 20 minutes' : mins > 10 ? 'Waiting over 10 minutes' : undefined
      }
    >
      {elapsedLabel(since, now)}
    </time>
  );
}

export const ITEM_STATUS_LABEL: Record<OrderItemStatus, string> = {
  PENDING: 'To do',
  PREPARING: 'Cooking',
  READY: 'Ready',
};
