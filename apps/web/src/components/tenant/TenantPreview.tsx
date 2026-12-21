'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { PLAIN_DISH, type PublicMenuDishDto, type TenantTheme } from '@scanzaa/shared';
import { CartBar, CategoryNav, MenuSection } from './MenuParts';
import { TenantButton } from './TenantButton';
import { TenantHeader } from './TenantHeader';
import { TenantHero } from './TenantHero';
import { TenantRoot } from './TenantRoot';

/** Sample menu for the preview only — labelled as such in the wizard; never shown on a real site. */
const dish = (
  id: string,
  name: string,
  description: string,
  rupees: number,
  isVeg: boolean,
  isAvailable = true,
) =>
  ({
    id,
    name,
    description,
    priceInPaise: rupees * 100,
    imageUrl: null,
    isVeg,
    spiceLevel: 0,
    isAvailable,
    isFeatured: false,
    prepTimeMins: null,
    ...PLAIN_DISH,
    options: [],
  }) satisfies PublicMenuDishDto;

const SAMPLE = [
  {
    id: 'starters',
    name: 'Starters',
    dishes: [
      dish('d1', 'Paneer Tikka', 'Cottage cheese cubes, char-grilled with peppers.', 220, true),
      dish('d2', 'Chicken 65', 'Crisp, spicy fried chicken with curry leaves.', 260, false),
      dish('d3', 'Veg Spring Rolls', 'Crunchy rolls with a sweet chilli dip.', 180, true, false),
    ],
  },
  {
    id: 'mains',
    name: 'Mains',
    dishes: [
      dish(
        'd4',
        'Masala Dosa',
        'Crisp rice crêpe with potato masala, sambar and chutney.',
        140,
        true,
      ),
      dish('d5', 'Veg Biryani', 'Fragrant basmati rice with vegetables and raita.', 240, true),
      dish('d6', 'Butter Chicken', 'Tandoori chicken in a creamy tomato gravy.', 320, false),
    ],
  },
];

export type PreviewDevice = 'desktop' | 'mobile';

/**
 * Live preview of a tenant site, built from the same components as /sites. Desktop renders at 1024 px and phone
 * at 375 px, each scaled down to fit the available width; the tenant components switch layout by container width.
 * Not interactive (inert): it's a picture of the site.
 */
export function TenantPreview({
  theme,
  name,
  qrOrdering,
  device,
}: {
  theme: TenantTheme;
  name: string;
  /** Guests can order from the QR (Prompt 21 ordering channels). */
  qrOrdering: boolean;
  device: PreviewDevice;
}) {
  const canOrder = qrOrdering;
  const width = device === 'desktop' ? 1024 : 375;
  return (
    <ScaledFrame width={width} maxHeight={device === 'desktop' ? 760 : 720}>
      <TenantRoot theme={theme} className="min-h-full">
        <TenantHeader
          name={name}
          logoUrl={theme.logoUrl}
          actions={!canOrder ? <TenantButton size="sm">Call waiter</TenantButton> : undefined}
        />
        <TenantHero
          hero={theme.hero}
          heroStyle={theme.layout.heroStyle}
          action={<TenantButton size="lg">{canOrder ? 'Order now' : 'See the menu'}</TenantButton>}
        />
        <CategoryNav
          categories={SAMPLE}
          activeId="starters"
          vegFilter={theme.layout.showVegFilter}
        />
        <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-6 @3xl:px-8 @3xl:py-10">
          {SAMPLE.map((c) => (
            <MenuSection key={c.id} {...c} menuStyle={theme.layout.menuStyle} canOrder={canOrder} />
          ))}
        </div>
        {canOrder && <CartBar count={2} totalPaise={36000} />}
      </TenantRoot>
    </ScaledFrame>
  );
}

/** Renders children at `width` px and scales them to fit the parent; the frame scrolls inside `maxHeight`. */
export function ScaledFrame({
  width,
  maxHeight,
  visibleHeight,
  children,
}: {
  width: number;
  maxHeight: number;
  /** On-screen height in px (the frame then shows more of the page as it scales down). */
  visibleHeight?: number;
  children: React.ReactNode;
}) {
  const outer = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const el = outer.current;
    if (!el) return;
    const update = () => setScale(Math.min(1, el.clientWidth / width));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [width]);

  return (
    <div ref={outer} className="flex w-full justify-center">
      <div
        className="overflow-hidden rounded-xl border border-line bg-white shadow-card"
        style={{ width: width * scale, height: visibleHeight ?? maxHeight * scale }}
      >
        <div
          tabIndex={0}
          role="region"
          aria-label="Site preview (scrolls)"
          className="overflow-y-auto focus-visible:outline-2 focus-visible:outline-brand-600"
          style={{
            width,
            height: visibleHeight ? visibleHeight / scale : maxHeight,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
          }}
        >
          <div inert className="min-h-full">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
