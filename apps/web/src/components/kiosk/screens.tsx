'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Image from 'next/image';
import { useMutation } from '@tanstack/react-query';
import { ArrowLeft, Check, Delete, ShoppingBag, UtensilsCrossed } from 'lucide-react';
import {
  KIOSK_DONE_SECONDS,
  PAIRING_CODE_LENGTH,
  type KioskOrderResultDto,
  type KioskSessionDto,
  type OrderType,
  type PublicRestaurantDto,
} from '@scanzaa/shared';
import { TenantButton } from '@/components/tenant/TenantButton';
import { cn } from '@/lib/cn';
import { getErrorMessage } from '@/lib/api';
import { kioskPair } from './api';

/** Restaurant logo, or its first letter on the primary colour. */
function Logo({ restaurant, className }: { restaurant: PublicRestaurantDto; className?: string }) {
  return restaurant.logoUrl ? (
    <Image
      src={restaurant.logoUrl}
      alt=""
      width={160}
      height={160}
      unoptimized
      className={cn('size-24 rounded-3xl object-cover', className)}
    />
  ) : (
    <span
      aria-hidden
      className={cn(
        'grid size-24 place-items-center rounded-3xl bg-(--t-primary) font-(family-name:--t-font-heading) text-5xl font-bold text-(--t-on-primary)',
        className,
      )}
    >
      {restaurant.name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

export function MessageScreen({
  title,
  message,
  action,
}: {
  title: string;
  message?: string;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <div className="grid h-dvh place-items-center p-8 text-center">
      <div className="max-w-xl">
        <h1 className="font-(family-name:--t-font-heading) text-4xl font-bold">{title}</h1>
        {message && <p className="mt-4 text-xl text-(--t-muted)">{message}</p>}
        {action && (
          <TenantButton size="lg" className="mt-8 h-16 px-10 text-xl" onClick={action.onClick}>
            {action.label}
          </TenantButton>
        )}
      </div>
    </div>
  );
}

// ---------- pairing ----------

export function PairScreen({
  slug,
  restaurant,
  onPaired,
}: {
  slug: string;
  restaurant: PublicRestaurantDto;
  onPaired: (s: KioskSessionDto) => void;
}) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const pair = useMutation({
    mutationFn: (c: string) => kioskPair(slug, c),
    onSuccess: onPaired,
    onError: (e) => {
      setError(getErrorMessage(e));
      setCode('');
    },
  });
  const press = (d: string) => {
    if (pair.isPending) return;
    setError('');
    setCode((c) => (c.length < PAIRING_CODE_LENGTH ? c + d : c));
  };
  const back = () => setCode((c) => c.slice(0, -1));

  // Send once all digits are in (a connected keyboard works too).
  useEffect(() => {
    if (code.length === PAIRING_CODE_LENGTH && !pair.isPending) pair.mutate(code);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the code changes
  }, [code]);
  const handler = useRef<(e: KeyboardEvent) => void>(() => undefined);
  handler.current = (e) => {
    if (/^\d$/.test(e.key)) press(e.key);
    else if (e.key === 'Backspace') back();
  };
  useEffect(() => {
    const fn = (e: KeyboardEvent) => handler.current(e);
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, []);

  return (
    <div className="grid min-h-dvh place-items-center overflow-y-auto p-6 select-none">
      <div className="w-full max-w-md text-center">
        <Logo restaurant={restaurant} className="mx-auto" />
        <h1 className="mt-5 font-(family-name:--t-font-heading) text-3xl font-bold">
          Connect this screen
        </h1>
        <p className="mt-2 text-(--t-muted)">
          Ask the manager for the 6-digit code (Dashboard → Kiosks).
        </p>
        <div
          className="my-6 flex justify-center gap-2.5"
          role="img"
          aria-label={`${code.length} of ${PAIRING_CODE_LENGTH} digits entered`}
        >
          {Array.from({ length: PAIRING_CODE_LENGTH }, (_, i) => (
            <span
              key={i}
              className={cn(
                'grid size-14 place-items-center rounded-xl border-2 text-3xl font-bold tabular-nums',
                i < code.length
                  ? 'border-(--t-primary) bg-(--t-primary-soft)'
                  : 'border-(--t-line)',
              )}
            >
              {code[i] ?? ''}
            </span>
          ))}
        </div>
        <p role="alert" className="mb-4 min-h-6 font-medium text-red-700">
          {pair.isPending ? 'Connecting…' : error}
        </p>
        <div className="grid grid-cols-3 gap-3">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <Key key={d} onClick={() => press(d)}>
              {d}
            </Key>
          ))}
          <span />
          <Key onClick={() => press('0')}>0</Key>
          <Key label="Delete last digit" onClick={back}>
            <Delete className="size-7" aria-hidden />
          </Key>
        </div>
      </div>
    </div>
  );
}

function Key({
  children,
  onClick,
  label,
}: {
  children: ReactNode;
  onClick: () => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="grid h-16 place-items-center rounded-2xl bg-(--t-surface) text-2xl font-semibold transition-colors active:bg-(--t-primary-soft)"
    >
      {children}
    </button>
  );
}

// ---------- "Tap to order" ----------

export function AttractScreen({
  restaurant,
  onStart,
}: {
  restaurant: PublicRestaurantDto;
  onStart: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onStart}
      className="grid h-dvh w-full place-items-center bg-linear-to-b from-(--t-primary-soft) to-(--t-bg) p-8 text-center"
    >
      <span className="flex flex-col items-center">
        <Logo restaurant={restaurant} className="size-36 text-7xl" />
        <span className="mt-8 font-(family-name:--t-font-heading) text-5xl font-bold">
          {restaurant.name}
        </span>
        <span className="mt-3 text-2xl text-(--t-muted)">Order here, pay at the counter</span>
        <span className="btn-shine t-btn mt-14 inline-flex h-24 items-center justify-center rounded-(--t-radius) px-16 text-4xl font-bold motion-safe:animate-pulse">
          Tap to order
        </span>
      </span>
    </button>
  );
}

// ---------- dine in / takeaway ----------

export function TypeScreen({
  onPick,
  onBack,
}: {
  onPick: (t: OrderType) => void;
  onBack: () => void;
}) {
  return (
    <div className="flex h-dvh flex-col p-8">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex h-14 items-center gap-2 self-start rounded-xl px-4 text-lg font-medium text-(--t-muted) active:bg-(--t-surface)"
      >
        <ArrowLeft className="size-6" aria-hidden /> Start over
      </button>
      <div className="grid flex-1 place-items-center">
        <div className="w-full max-w-4xl text-center">
          <h1 className="font-(family-name:--t-font-heading) text-5xl font-bold">
            How would you like to eat?
          </h1>
          <div className="mt-12 grid gap-6 landscape:grid-cols-2">
            <TypeCard
              icon={<UtensilsCrossed className="size-16" aria-hidden />}
              title="Dine in"
              hint="Eat here at the restaurant"
              onClick={() => onPick('DINE_IN')}
            />
            <TypeCard
              icon={<ShoppingBag className="size-16" aria-hidden />}
              title="Takeaway"
              hint="Take it with you"
              onClick={() => onPick('TAKEAWAY')}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function TypeCard({
  icon,
  title,
  hint,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  hint: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col items-center gap-4 rounded-(--t-card-radius) border-2 border-(--t-line) bg-(--t-surface) px-8 py-12 text-(--t-text) transition-colors active:border-(--t-primary) active:bg-(--t-primary-soft)"
    >
      <span className="text-(--t-primary-text)">{icon}</span>
      <span className="font-(family-name:--t-font-heading) text-4xl font-bold">{title}</span>
      <span className="text-xl text-(--t-muted)">{hint}</span>
    </button>
  );
}

// ---------- order number ----------

export function DoneScreen({
  result,
  restaurantName,
  onNew,
}: {
  result: KioskOrderResultDto;
  restaurantName: string;
  onNew: () => void;
}) {
  const [left, setLeft] = useState(KIOSK_DONE_SECONDS);
  useEffect(() => {
    const t = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="grid h-dvh place-items-center p-8 text-center">
      <div className="max-w-2xl">
        <span className="mx-auto grid size-20 place-items-center rounded-full bg-(--t-primary) text-(--t-on-primary)">
          <Check className="size-12" aria-hidden />
        </span>
        <h1 className="mt-6 font-(family-name:--t-font-heading) text-4xl font-bold">
          Thank you! Your order is in.
        </h1>
        <p className="mt-8 text-2xl text-(--t-muted)">Your order number</p>
        <p
          className="font-(family-name:--t-font-heading) text-[10rem] leading-none font-bold tabular-nums"
          aria-label={`Order number ${result.orderNumber}`}
        >
          {result.orderNumber}
        </p>
        <p className="mt-8 text-2xl">
          Please pay at the counter and keep this number.
          <br />
          <span className="text-(--t-muted)">
            {restaurantName} will call it out when it is ready.
          </span>
        </p>
        <TenantButton size="lg" className="mt-10 h-16 px-10 text-xl" onClick={onNew}>
          Start a new order
        </TenantButton>
        <p className="mt-4 text-(--t-muted)" aria-live="off">
          This screen resets in {left}s
        </p>
      </div>
    </div>
  );
}

// ---------- idle warning ----------

export function IdleWarning({ seconds }: { seconds: number }) {
  return (
    <div
      role="alertdialog"
      aria-label="Are you still there?"
      className="absolute inset-0 z-50 grid place-items-center bg-black/70 p-8 text-center text-white"
    >
      <div>
        <p className="font-(family-name:--t-font-heading) text-5xl font-bold">
          Are you still there?
        </p>
        <p className="mt-4 text-2xl">
          Touch the screen to keep your order. Starting over in {seconds}s…
        </p>
      </div>
    </div>
  );
}
