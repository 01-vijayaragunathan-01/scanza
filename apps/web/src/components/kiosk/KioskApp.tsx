'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  KIOSK_DONE_SECONDS,
  KIOSK_IDLE_SECONDS,
  KIOSK_WARN_SECONDS,
  type KioskOrderResultDto,
  type KioskSessionDto,
  type OrderType,
  type PublicMenuDto,
  type PublicRestaurantDto,
} from '@scanzaa/shared';
import { ApiError, getErrorMessage } from '@/lib/api';
import { isNotPaired, kioskMenu, kioskOrder, kioskSession } from './api';
import { splitKey } from '@/components/restaurant/OptionChooser';
import { MenuScreen } from './MenuScreen';
import {
  AttractScreen,
  DoneScreen,
  IdleWarning,
  MessageScreen,
  PairScreen,
  TypeScreen,
} from './screens';

type Screen = 'attract' | 'type' | 'menu' | 'done';
/** dish (+ option) → quantity; keys from cartKey(). */
export type Cart = Record<string, number>;

/**
 * The self-order kiosk (SCANZAA.md Prompt 26): pair → "Tap to order" → dine in / takeaway → menu → order number.
 * It runs full screen, scales its text to the screen (10" tablets up to 32" portrait kiosks) and forgets a
 * half-finished order after KIOSK_IDLE_SECONDS without a touch (with a KIOSK_WARN_SECONDS warning first).
 */
export function KioskApp({
  slug,
  restaurant,
  initialMenu,
}: {
  slug: string;
  restaurant: PublicRestaurantDto;
  initialMenu: PublicMenuDto | null;
}) {
  const qc = useQueryClient();
  const [screen, setScreen] = useState<Screen>('attract');
  const [orderType, setOrderType] = useState<OrderType | null>(null);
  const [cart, setCart] = useState<Cart>({});
  const [showCart, setShowCart] = useState(false);
  const [done, setDone] = useState<KioskOrderResultDto | null>(null);
  const [warn, setWarn] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const lastTouch = useRef(Date.now());

  // ----- device session (also the heartbeat that keeps the kiosk "online" on the dashboard) -----
  const sessionKey = ['kiosk', slug, 'session'] as const;
  const session = useQuery({
    queryKey: sessionKey,
    queryFn: () => kioskSession(slug),
    refetchInterval: 60_000,
    retry: (count, e) => !isNotPaired(e) && count < 2,
  });
  const notPaired = isNotPaired(session.error);

  const menu = useQuery({
    queryKey: ['kiosk', slug, 'menu'],
    queryFn: () => kioskMenu(slug),
    ...(initialMenu ? { initialData: initialMenu } : {}),
    refetchInterval: 60_000,
    enabled: !!session.data && !notPaired,
  });

  const reset = useCallback(() => {
    setScreen('attract');
    setOrderType(null);
    setCart({});
    setShowCart(false);
    setDone(null);
    setWarn(null);
    setError(null);
  }, []);

  // ----- idle: warn, then start over -----
  useEffect(() => {
    const touch = () => {
      lastTouch.current = Date.now();
      setWarn(null);
    };
    const events = ['pointerdown', 'keydown', 'touchstart'] as const;
    events.forEach((e) => window.addEventListener(e, touch, { passive: true }));
    const timer = setInterval(() => {
      if (screen !== 'type' && screen !== 'menu') return setWarn(null);
      const idle = (Date.now() - lastTouch.current) / 1000;
      if (idle >= KIOSK_IDLE_SECONDS) return reset();
      setWarn(
        idle >= KIOSK_IDLE_SECONDS - KIOSK_WARN_SECONDS
          ? Math.ceil(KIOSK_IDLE_SECONDS - idle)
          : null,
      );
    }, 1000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, touch));
      clearInterval(timer);
    };
  }, [screen, reset]);

  // ----- the order-number screen goes away by itself -----
  useEffect(() => {
    if (screen !== 'done') return;
    const t = setTimeout(reset, KIOSK_DONE_SECONDS * 1000);
    return () => clearTimeout(t);
  }, [screen, reset]);

  // ----- screen scaling (rem-based sizes follow the screen), keep awake, no long-press menus -----
  useEffect(() => {
    const html = document.documentElement;
    const before = html.style.fontSize;
    // 800 px (tablet) → 18 px, 1080 px wide portrait kiosk → 26 px.
    html.style.fontSize = 'clamp(16px, calc(2.86vmin - 5px), 30px)';
    return () => {
      html.style.fontSize = before;
    };
  }, []);
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const ask = () => {
      navigator.wakeLock
        ?.request('screen')
        .then((l) => (lock = l))
        .catch(() => undefined); // not allowed / not supported: the device's own settings apply
    };
    ask();
    const onVisible = () => document.visibilityState === 'visible' && ask();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      void lock?.release().catch(() => undefined);
    };
  }, []);

  const place = useMutation({
    mutationFn: (customerName: string) =>
      kioskOrder(slug, {
        orderType: orderType ?? 'DINE_IN',
        items: Object.entries(cart).map(([key, quantity]) => {
          const { dishId, option } = splitKey(key);
          return { dishId, quantity, ...(option ? { option } : {}) };
        }),
        ...(customerName ? { customerName } : {}),
      }),
    onSuccess: (r) => {
      setDone(r);
      setCart({});
      setShowCart(false);
      setError(null);
      setScreen('done');
    },
    onError: (e) => {
      if (isNotPaired(e)) return void qc.invalidateQueries({ queryKey: sessionKey });
      if (e instanceof ApiError && e.status === 409) {
        // A dish sold out while the guest was choosing: refresh the menu so it shows as sold out.
        void qc.invalidateQueries({ queryKey: ['kiosk', slug, 'menu'] });
      }
      setError(getErrorMessage(e));
    },
  });

  // ----- which screen -----
  const sess: KioskSessionDto | undefined = session.data;
  if (notPaired) {
    return (
      <PairScreen
        slug={slug}
        restaurant={restaurant}
        onPaired={(s) => {
          qc.setQueryData(sessionKey, s);
          reset();
        }}
      />
    );
  }
  if (!sess) {
    return session.isError ? (
      <MessageScreen
        title="Can’t connect right now"
        message="Please check the internet connection. This screen will try again."
        action={{ label: 'Try again', onClick: () => void session.refetch() }}
      />
    ) : (
      <MessageScreen title="Loading…" />
    );
  }
  if (!sess.orderingEnabled) {
    return (
      <MessageScreen
        title="Ordering here is paused"
        message="Please order at the counter. Thank you!"
      />
    );
  }

  const data = menu.data;
  return (
    <div className="relative flex h-dvh w-full flex-col overflow-hidden select-none touch-manipulation overscroll-none">
      {screen === 'attract' && (
        <AttractScreen
          restaurant={restaurant}
          onStart={() => {
            lastTouch.current = Date.now();
            setScreen('type');
          }}
        />
      )}
      {screen === 'type' && (
        <TypeScreen
          onBack={reset}
          onPick={(t) => {
            setOrderType(t);
            setScreen('menu');
          }}
        />
      )}
      {screen === 'menu' && orderType && (
        <MenuScreen
          restaurant={restaurant}
          menu={data ?? { categories: [], offers: [] }}
          menuError={menu.isError && !data}
          orderType={orderType}
          cart={cart}
          setCart={setCart}
          showCart={showCart}
          setShowCart={setShowCart}
          placing={place.isPending}
          error={error}
          onPlace={(name) => {
            setError(null);
            place.mutate(name);
          }}
          onChangeType={() => setScreen('type')}
          onBack={() => setScreen('type')}
        />
      )}
      {screen === 'done' && done && (
        <DoneScreen result={done} restaurantName={restaurant.name} onNew={reset} />
      )}
      {warn !== null && <IdleWarning seconds={warn} />}
    </div>
  );
}
