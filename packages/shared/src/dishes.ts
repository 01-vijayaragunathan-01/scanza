/**
 * Dish options (SCANZAA.md Prompt 30): how a dish is priced and what kind of dish it is. Used by the API (pricing
 * every order on the server) and by every screen where a dish is picked (QR menu, waiter, quick bill, kiosk).
 */

/** Single price; portions (Quarter / Half / Full…); or Dry & Gravy — each option with its own price. */
export const DishPricing = {
  SINGLE: 'SINGLE',
  PORTIONS: 'PORTIONS',
  DRY_GRAVY: 'DRY_GRAVY',
} as const;
export type DishPricing = (typeof DishPricing)[keyof typeof DishPricing];

/**
 * STANDARD / REGULAR: an everyday dish. SPECIAL / SEASONAL: shows a tag and may be offered only between two dates.
 * BOTH: a regular and a special version, each with its price (the guest picks one).
 */
export const DishType = {
  STANDARD: 'STANDARD',
  REGULAR: 'REGULAR',
  SPECIAL: 'SPECIAL',
  SEASONAL: 'SEASONAL',
  BOTH: 'BOTH',
} as const;
export type DishType = (typeof DishType)[keyof typeof DishType];

export const DISH_PRICING_LABEL: Record<DishPricing, string> = {
  SINGLE: 'Single price',
  PORTIONS: 'Portions (¼, ½, Full)',
  DRY_GRAVY: 'Dry & Gravy',
};
export const DISH_TYPE_LABEL: Record<DishType, string> = {
  STANDARD: 'Standard',
  REGULAR: 'Regular',
  SPECIAL: 'Special',
  SEASONAL: 'Seasonal',
  BOTH: 'Both',
};
/** The tag guests see when none is typed. */
export const DEFAULT_TYPE_TAG: Partial<Record<DishType, string>> = {
  SPECIAL: 'Special',
  SEASONAL: 'Seasonal',
  BOTH: 'Special',
};
export const DEFAULT_OPTIONS: Record<Exclude<DishPricing, 'SINGLE'>, string[]> = {
  PORTIONS: ['Quarter', 'Half', 'Full'],
  DRY_GRAVY: ['Dry', 'Gravy'],
};
export const MAX_DISH_OPTIONS = 6;

export type DishOptionDto = { name: string; priceInPaise: number };
export type ComboItemDto = { name: string; quantity: number };
export const MAX_COMBO_ITEMS = 10;

/** "Combo 1 (1× Biryani, 1× Coke)": what the kitchen and the bill see. */
export const comboName = (name: string, items: ComboItemDto[] | null | undefined) =>
  items?.length ? `${name} (${items.map((i) => `${i.quantity}× ${i.name}`).join(', ')})` : name;

/** An everyday single-price dish: the Prompt 30 fields of a dish made before options existed (previews, samples). */
export const PLAIN_DISH = {
  pricing: 'SINGLE',
  dishType: 'STANDARD',
  typeTag: null,
  specialPriceInPaise: null,
  availableFrom: null,
  availableTo: null,
  topImageUrl: null,
  options: [],
  comboItems: null,
} as const satisfies Omit<DishPricingFields, 'priceInPaise'> & {
  topImageUrl: null;
  comboItems: null;
};

/** The fields the rules below need (DishDto and PublicMenuDishDto both have them). */
export type DishPricingFields = {
  priceInPaise: number;
  pricing: DishPricing;
  dishType: DishType;
  typeTag: string | null;
  specialPriceInPaise: number | null;
  availableFrom: string | null;
  availableTo: string | null;
  options: DishOptionDto[];
};

/** The tag to show on the dish, or null for everyday dishes. */
export function dishTag(d: Pick<DishPricingFields, 'dishType' | 'typeTag'>): string | null {
  const fallback = DEFAULT_TYPE_TAG[d.dishType];
  return fallback ? d.typeTag?.trim() || fallback : null;
}

/**
 * What the guest must choose between, in order. Empty = one price, nothing to choose. A BOTH dish gives
 * "Regular" and its special version (named by its tag).
 */
export function dishChoices(d: DishPricingFields): DishOptionDto[] {
  if (d.pricing !== 'SINGLE') return d.options;
  if (d.dishType === 'BOTH' && d.specialPriceInPaise != null) {
    return [
      { name: 'Regular', priceInPaise: d.priceInPaise },
      { name: dishTag(d) ?? 'Special', priceInPaise: d.specialPriceInPaise },
    ];
  }
  return [];
}

/** Lowest price (for "from ₹X" on lists). */
export const dishFromPrice = (d: DishPricingFields) => {
  const c = dishChoices(d);
  return c.length ? Math.min(...c.map((o) => o.priceInPaise)) : d.priceInPaise;
};

/** Special / seasonal dishes with dates are offered only between them (IST calendar days, inclusive). */
export function isInSeason(
  d: Pick<DishPricingFields, 'dishType' | 'availableFrom' | 'availableTo'>,
  todayIst: string,
): boolean {
  if (d.dishType !== 'SPECIAL' && d.dishType !== 'SEASONAL') return true;
  if (d.availableFrom && todayIst < d.availableFrom) return false;
  if (d.availableTo && todayIst > d.availableTo) return false;
  return true;
}

/** "Chicken Tikka (Half)": the name on orders, the kitchen screen and bills. */
export const lineName = (dishName: string, option?: string | null) =>
  option ? `${dishName} (${option})` : dishName;
