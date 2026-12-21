import Image from 'next/image';
import { ShoppingBag } from 'lucide-react';
import {
  dishChoices,
  dishFromPrice,
  dishOffer,
  dishTag,
  type OfferRule,
  type PublicMenuDishDto,
  type TenantTheme,
} from '@scanzaa/shared';
import { cn } from '@/lib/cn';
import { TenantButton } from './TenantButton';
import { formatPrice } from './theme';

type MenuStyle = TenantTheme['layout']['menuStyle'];

/** Indian food-label convention: green square = veg, red/brown = non-veg. Colours are fixed on purpose. */
export function VegMark({ isVeg, className }: { isVeg: boolean; className?: string }) {
  return (
    <span
      role="img"
      aria-label={isVeg ? 'Vegetarian' : 'Non-vegetarian'}
      className={cn(
        'inline-grid size-4 shrink-0 place-items-center rounded-[3px] border-2 bg-white',
        isVeg ? 'border-green-700' : 'border-red-800',
        className,
      )}
    >
      <span className={cn('size-1.5 rounded-full', isVeg ? 'bg-green-700' : 'bg-red-800')} />
    </span>
  );
}

/** Category pills (scroll sideways on phones). */
export function CategoryNav({
  categories,
  activeId,
  vegFilter,
}: {
  categories: { id: string; name: string }[];
  activeId?: string;
  /** Show the "Veg only" pill (layout.showVegFilter). */
  vegFilter?: boolean;
}) {
  return (
    <nav aria-label="Menu categories" className="border-b border-(--t-line) bg-(--t-bg)">
      <div className="mx-auto flex max-w-6xl items-center gap-2 overflow-x-auto px-4 py-3 @3xl:px-8">
        {vegFilter && (
          <span className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-(--t-line) px-3 text-sm">
            <VegMark isVeg /> Veg only
          </span>
        )}
        {categories.map((c) => (
          <a
            key={c.id}
            href={`#cat-${c.id}`}
            aria-current={c.id === activeId ? 'true' : undefined}
            className={cn(
              'inline-flex h-8 shrink-0 items-center rounded-full px-3 text-sm font-medium',
              c.id === activeId
                ? 'bg-(--t-primary) text-(--t-on-primary)'
                : 'bg-(--t-surface) text-(--t-text) hover:bg-(--t-primary-soft)',
            )}
          >
            {c.name}
          </a>
        ))}
      </div>
    </nav>
  );
}

function DishImage({ dish, className }: { dish: PublicMenuDishDto; className?: string }) {
  return (
    <div className={cn('relative overflow-hidden bg-(--t-primary-soft)', className)}>
      {dish.imageUrl ? (
        <Image
          src={dish.imageUrl}
          alt=""
          fill
          unoptimized
          sizes="(min-width: 768px) 280px, 40vw"
          className="object-cover"
        />
      ) : (
        // Grid tiles keep their shape without a photo: the dish's initial on a soft wash.
        <span
          aria-hidden
          className="absolute inset-0 grid place-items-center bg-linear-135 from-(--t-primary-soft) to-(--t-surface) font-(family-name:--t-font-heading) text-4xl font-bold text-(--t-primary-soft-text) opacity-80"
        >
          {dish.name.trim().charAt(0).toUpperCase()}
        </span>
      )}
    </div>
  );
}

/** One dish in the theme's menu style. `canOrder` false (waiter-only mode) hides the Add button. */
export function DishCard({
  dish,
  menuStyle,
  currency,
  canOrder = true,
  onAdd,
  inCart = 0,
  categoryId = '',
  offers,
}: {
  dish: PublicMenuDishDto;
  menuStyle: MenuStyle;
  currency?: string;
  canOrder?: boolean;
  /** For offers on a whole category (Prompt 31). */
  categoryId?: string;
  offers?: OfferRule[] | undefined;
  /** Opens the dish sheet on the live site; the wizard preview leaves it out. */
  onAdd?: (dish: PublicMenuDishDto) => void;
  /** How many of this dish are in the cart (shown on the button). */
  inCart?: number;
}) {
  const soldOut = !dish.isAvailable;
  // "Both" dishes show their tag in the choices, not on the card.
  const tag = dish.dishType === 'BOTH' ? null : dishTag(dish);
  const from = dishFromPrice(dish);
  const deal = offers?.length
    ? dishOffer({ id: dish.id, categoryId, pricePaise: from }, offers, new Date())
    : null;
  const cut = deal && deal.pricePaise < from ? deal.pricePaise : null;
  const add = canOrder ? (
    <TenantButton
      size="sm"
      disabled={soldOut}
      aria-label={soldOut ? `${dish.name} is sold out` : `Add ${dish.name}`}
      onClick={onAdd ? () => onAdd(dish) : undefined}
    >
      {soldOut ? 'Sold out' : inCart > 0 ? `Added · ${inCart}` : 'Add'}
    </TenantButton>
  ) : soldOut ? (
    <span className="text-sm text-(--t-muted)">Sold out</span>
  ) : null;
  const heading = (
    <h3 className="flex items-start gap-2 font-(family-name:--t-font-heading) font-semibold">
      <VegMark isVeg={dish.isVeg} className="mt-0.5" />
      <span className="min-w-0">
        {/* The name opens the dish's details for everyone (browsing guests too). */}
        {onAdd ? (
          <button
            type="button"
            onClick={() => onAdd(dish)}
            className="text-left underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-(--t-primary)"
          >
            {dish.name}
          </button>
        ) : (
          dish.name
        )}
        {[tag, ...(deal?.labels ?? [])].filter(Boolean).map((t) => (
          <span
            key={t}
            className="ml-2 inline-block rounded-full bg-(--t-primary-soft) px-2 py-0.5 align-middle text-xs font-semibold text-(--t-primary-soft-text)"
          >
            {t}
          </span>
        ))}
      </span>
    </h3>
  );
  const combo = dish.comboItems?.length
    ? dish.comboItems.map((c) => `${c.quantity}× ${c.name}`).join(' · ')
    : null;
  const description =
    combo || dish.description ? (
      <p className="mt-1 line-clamp-2 text-sm text-(--t-muted)">
        {combo && <span className="font-medium text-(--t-text)">{combo}. </span>}
        {dish.description}
      </p>
    ) : null;
  const price = (
    <span className="font-semibold tabular-nums">
      {dishChoices(dish).length > 0 && (
        <span className="mr-1 text-sm font-normal text-(--t-muted)">from</span>
      )}
      {cut != null && (
        <s className="mr-1.5 text-sm font-normal text-(--t-muted)">{formatPrice(from, currency)}</s>
      )}
      {formatPrice(cut ?? from, currency)}
    </span>
  );

  if (menuStyle === 'list') {
    return (
      <article
        className={cn(
          'flex items-start gap-4 border-b border-(--t-line) py-4',
          soldOut && 'opacity-60',
        )}
      >
        <div className="min-w-0 flex-1">
          {heading}
          {description}
          <div className="mt-2">{price}</div>
        </div>
        <div className="flex shrink-0 flex-col items-center gap-2">
          {dish.imageUrl && <DishImage dish={dish} className="size-20 rounded-(--t-card-radius)" />}
          {add}
        </div>
      </article>
    );
  }

  if (menuStyle === 'grid') {
    return (
      <article
        className={cn(
          'flex flex-col overflow-hidden rounded-(--t-card-radius) bg-(--t-surface)',
          soldOut && 'opacity-60',
        )}
      >
        <DishImage dish={dish} className="aspect-square" />
        <div className="flex flex-1 flex-col p-3">
          {heading}
          <div className="mt-auto flex items-center justify-between gap-2 pt-3">
            {price}
            {add}
          </div>
        </div>
      </article>
    );
  }

  // cards
  return (
    <article className={cn('flex gap-3 t-card p-3 shadow-sm', soldOut && 'opacity-60')}>
      {dish.imageUrl && (
        <DishImage
          dish={dish}
          className="size-24 shrink-0 rounded-[calc(var(--t-card-radius)*0.7)]"
        />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        {heading}
        {description}
        <div className="mt-auto flex items-center justify-between gap-2 pt-2">
          {price}
          {add}
        </div>
      </div>
    </article>
  );
}

/** A category heading and its dishes in the theme's menu style. */
export function MenuSection({
  id,
  name,
  dishes,
  menuStyle,
  currency,
  canOrder,
  onAdd,
  cartCounts,
  offers,
  hideHeading = false,
}: {
  id: string;
  name: string;
  hideHeading?: boolean;
  dishes: PublicMenuDishDto[];
  offers?: OfferRule[] | undefined;
  menuStyle: MenuStyle;
  currency?: string;
  canOrder?: boolean;
  onAdd?: (dish: PublicMenuDishDto) => void;
  cartCounts?: ReadonlyMap<string, number>;
}) {
  return (
    <section id={`cat-${id}`} aria-labelledby={`cat-${id}-title`} className="scroll-mt-32">
      <h2
        id={`cat-${id}-title`}
        className={cn(
          'mb-3 font-(family-name:--t-font-heading) text-xl font-bold @3xl:text-2xl',
          hideHeading && 'sr-only',
        )}
      >
        {name}
      </h2>
      <div
        className={cn(
          menuStyle === 'grid' && 'grid grid-cols-2 gap-3 @2xl:grid-cols-3 @4xl:grid-cols-4',
          menuStyle === 'cards' && 'grid gap-3 @3xl:grid-cols-2',
          menuStyle === 'list' && '@3xl:grid @3xl:grid-cols-2 @3xl:gap-x-10',
        )}
      >
        {dishes.map((d) => (
          <DishCard
            key={d.id}
            dish={d}
            categoryId={id}
            offers={offers}
            menuStyle={menuStyle}
            currency={currency}
            canOrder={canOrder}
            onAdd={onAdd}
            inCart={cartCounts?.get(d.id) ?? 0}
          />
        ))}
      </div>
    </section>
  );
}

/** Floating cart button (bottom of the screen). */
export function CartBar({
  count,
  totalPaise,
  currency,
  onClick,
}: {
  count: number;
  totalPaise: number;
  currency?: string;
  /** Opens the cart (live site only). */
  onClick?: () => void;
}) {
  return (
    <div className="pointer-events-none sticky bottom-0 z-10 flex justify-center px-4 pt-2 pb-4">
      <TenantButton
        size="lg"
        className="pointer-events-auto w-full max-w-md justify-between shadow-lg"
        onClick={onClick}
        aria-haspopup={onClick ? 'dialog' : undefined}
      >
        <span className="inline-flex items-center gap-2">
          <ShoppingBag className="size-5" aria-hidden />
          {count} {count === 1 ? 'item' : 'items'}
        </span>
        <span className="tabular-nums">View cart · {formatPrice(totalPaise, currency)}</span>
      </TenantButton>
    </div>
  );
}
