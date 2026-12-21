import {
  amountInWords,
  applyLineOffers,
  isOfferLive,
  offerLabel,
  offerProblem,
  orderDiscountFor,
  type OfferRule,
  computeBillTotals,
  discountPaiseFor,
  filterByPlaceLabel,
  financialYearOf,
  formatBillNumber,
  orderTotals,
} from '@scanzaa/shared';
import { describe, expect, it } from 'vitest';

/** Bill maths, numbering and wording (SCANZAA.md Prompt 24). Pure functions: no database. */

const calc = (
  subtotalPaise: number,
  taxPercent: number,
  pricesIncludeTax = false,
  discount: Parameters<typeof computeBillTotals>[0]['discount'] = null,
) => computeBillTotals({ subtotalPaise, taxPercent, pricesIncludeTax, discount });

describe('computeBillTotals', () => {
  it('prices excluding GST: tax is added, split into equal CGST / SGST, total rounded to the rupee', () => {
    // ₹580.00 at 5 %: tax 29.00 (14.50 + 14.50), total 609.00.
    expect(calc(58_000, 5)).toEqual({
      subtotalPaise: 58_000,
      offerDiscountPaise: 0,
      discountPaise: 0,
      taxableValuePaise: 58_000,
      cgstPaise: 1450,
      sgstPaise: 1450,
      taxPaise: 2900,
      roundOffPaise: 0,
      totalPaise: 60_900,
    });
    // ₹253.00 at 5 %: tax 12.65 → 6.33 + 6.33 (12.66), 265.66 → ₹266, round off +0.34.
    const r = calc(25_300, 5);
    expect(r.cgstPaise).toBe(r.sgstPaise);
    expect(r.taxPaise).toBe(1266);
    expect(r.totalPaise).toBe(26_600);
    expect(r.roundOffPaise).toBe(34);
    expect(r.subtotalPaise - r.discountPaise + r.taxPaise + r.roundOffPaise).toBe(r.totalPaise);
  });

  it('prices including GST: the total stays the price, the tax inside it is shown', () => {
    // ₹105.00 inclusive at 5 %: taxable 100.00, tax 5.00 (2.50 + 2.50).
    expect(calc(10_500, 5, true)).toEqual({
      subtotalPaise: 10_500,
      offerDiscountPaise: 0,
      discountPaise: 0,
      taxableValuePaise: 10_000,
      cgstPaise: 250,
      sgstPaise: 250,
      taxPaise: 500,
      roundOffPaise: 0,
      totalPaise: 10_500,
    });
    const odd = calc(24_900, 12, true); // ₹249 inclusive at 12 %
    expect(odd.cgstPaise).toBe(odd.sgstPaise);
    expect(odd.taxableValuePaise + odd.taxPaise).toBe(24_900);
    expect(odd.totalPaise).toBe(24_900);
  });

  it('a percentage discount comes off before tax', () => {
    // ₹1000 − 10 % = 900, + 5 % = 945.
    const r = calc(100_000, 5, false, { kind: 'PERCENT', value: 1000 });
    expect(r.discountPaise).toBe(10_000);
    expect(r.taxableValuePaise).toBe(90_000);
    expect(r.taxPaise).toBe(4500);
    expect(r.totalPaise).toBe(94_500);
  });

  it('an amount discount works the same and can never exceed the subtotal', () => {
    expect(calc(50_000, 5, false, { kind: 'AMOUNT', value: 5000 }).totalPaise).toBe(47_300); // 450 + 22.50 = 472.50 → 473
    const all = calc(50_000, 5, false, { kind: 'AMOUNT', value: 99_999_999 });
    expect(all.discountPaise).toBe(50_000);
    expect(all.totalPaise).toBe(0);
    expect(all.taxPaise).toBe(0);
    expect(discountPaiseFor(0, { kind: 'PERCENT', value: 5000 })).toBe(0);
  });

  it('a rate of 0 means no GST lines, and inclusive makes no difference', () => {
    for (const inclusive of [false, true]) {
      const r = calc(33_300, 0, inclusive);
      expect(r.taxPaise).toBe(0);
      expect(r.cgstPaise).toBe(0);
      expect(r.taxableValuePaise).toBe(33_300);
      expect(r.totalPaise).toBe(33_300);
    }
  });

  it('rounds half a rupee up and reports the round off', () => {
    const r = calc(10_050, 0); // ₹100.50
    expect(r.totalPaise).toBe(10_100);
    expect(r.roundOffPaise).toBe(50);
    expect(calc(10_049, 0).roundOffPaise).toBe(-49);
  });

  it('holds together for lots of amounts and rates', () => {
    for (const rate of [0, 5, 12, 18, 28]) {
      for (const inclusive of [false, true]) {
        for (let sub = 0; sub <= 250_000; sub += 7_919) {
          const r = calc(sub, rate, inclusive, { kind: 'PERCENT', value: 750 });
          expect(r.cgstPaise).toBe(r.sgstPaise);
          expect(r.taxPaise).toBe(r.cgstPaise + r.sgstPaise);
          expect(r.totalPaise % 100).toBe(0);
          const before = inclusive
            ? r.subtotalPaise - r.discountPaise
            : r.subtotalPaise - r.discountPaise + r.taxPaise;
          expect(before + r.roundOffPaise).toBe(r.totalPaise);
          expect(Math.abs(r.roundOffPaise)).toBeLessThanOrEqual(50);
        }
      }
    }
  });
});

describe('orderTotals (what guests see in the cart)', () => {
  it('exclusive keeps the original rule; inclusive agrees with the bill', () => {
    expect(orderTotals(24_900, 5, false)).toEqual({ taxPaise: 1245, totalPaise: 26_145 });
    expect(orderTotals(10_500, 5, true)).toEqual({ taxPaise: 500, totalPaise: 10_500 });
    expect(orderTotals(10_500, 0, true)).toEqual({ taxPaise: 0, totalPaise: 10_500 });
    // One order, no discount: the bill's tax equals the cart's tax (inclusive).
    expect(calc(24_900, 12, true).taxPaise).toBe(orderTotals(24_900, 12, true).taxPaise);
  });
});

describe('financial year (April to March, IST)', () => {
  it('rolls over at midnight IST on 1 April', () => {
    expect(financialYearOf(new Date('2026-12-14T10:00:00+05:30'))).toBe('2026-27');
    expect(financialYearOf(new Date('2027-03-31T23:59:59+05:30'))).toBe('2026-27');
    expect(financialYearOf(new Date('2027-04-01T00:00:00+05:30'))).toBe('2027-28');
    // 31 March 19:00 UTC is already 1 April in India.
    expect(financialYearOf(new Date('2027-03-31T19:00:00Z'))).toBe('2027-28');
    expect(financialYearOf(new Date('2026-04-01T00:00:00+05:30'))).toBe('2026-27');
    expect(financialYearOf(new Date('2026-03-31T23:59:59+05:30'))).toBe('2025-26');
    expect(financialYearOf(new Date('2099-06-01T00:00:00+05:30'))).toBe('2099-00');
  });

  it('formats bill numbers', () => {
    expect(formatBillNumber('DB', '2026-27', 127)).toBe('DB/2026-27/00127');
    expect(formatBillNumber(null, '2026-27', 1)).toBe('2026-27/00001');
    expect(formatBillNumber('', '2026-27', 123456)).toBe('2026-27/123456');
  });
});

describe('amountInWords', () => {
  it('writes Indian-style amounts', () => {
    expect(amountInWords(0)).toBe('Rupees Zero Only');
    expect(amountInWords(54_800)).toBe('Rupees Five Hundred Forty-Eight Only');
    expect(amountInWords(10_000)).toBe('Rupees One Hundred Only');
    expect(amountInWords(1_900)).toBe('Rupees Nineteen Only');
    expect(amountInWords(123_400)).toBe('Rupees One Thousand Two Hundred Thirty-Four Only');
    expect(amountInWords(10_000_000)).toBe('Rupees One Lakh Only');
    expect(amountInWords(1_234_567_800)).toBe(
      'Rupees One Crore Twenty-Three Lakh Forty-Five Thousand Six Hundred Seventy-Eight Only',
    );
    expect(amountInWords(5_000_000_000)).toBe('Rupees Five Crore Only');
    expect(amountInWords(25_050)).toBe('Rupees Two Hundred Fifty and Fifty Paise Only');
  });
});

describe('filterByPlaceLabel (finding a waiting order by the number a guest says)', () => {
  const rows = ['Kiosk #4', 'Kiosk #14', 'Kiosk #41', 'Counter #14', 'T4', 'T14', 'Bar 2'].map(
    (placeLabel) => ({ placeLabel }),
  );
  const find = (text: string) => filterByPlaceLabel(rows, text).map((r) => r.placeLabel);

  it('empty text keeps everything', () => {
    expect(find('')).toHaveLength(rows.length);
    expect(find('   ')).toHaveLength(rows.length);
  });
  it('digits match the number exactly, not as a prefix or inside another number', () => {
    expect(find('14')).toEqual(['Kiosk #14', 'Counter #14', 'T14']);
    expect(find('4')).toEqual(['Kiosk #4', 'T4']);
    expect(find('#14')).toEqual(['Kiosk #14', 'Counter #14', 'T14']);
  });
  it('words and letters narrow it further, in any case, with or without spaces and #', () => {
    expect(find('kiosk 14')).toEqual(['Kiosk #14']);
    expect(find('KIOSK#14')).toEqual(['Kiosk #14']);
    expect(find('counter')).toEqual(['Counter #14']);
    expect(find('t4')).toEqual(['T4']);
  });
  it('falls back to "contains" when no number is exactly that', () => {
    expect(find('1')).toEqual(['Kiosk #14', 'Kiosk #41', 'Counter #14', 'T14']);
    expect(find('99')).toEqual([]);
  });
});

describe('offers (Prompt 31, pure)', () => {
  const base = {
    percent: null,
    amountPaise: null,
    dishIds: [] as string[],
    categoryIds: [] as string[],
    buyQty: null,
    getQty: null,
    minOrderPaise: null,
    maxDiscountPaise: null,
    startsOn: null,
    endsOn: null,
    days: [] as number[],
    startTime: null,
    endTime: null,
  };
  const cut = (o: Partial<OfferRule>): OfferRule => ({
    ...base,
    id: 'c',
    name: 'Cut',
    kind: 'PRICE_CUT',
    ...o,
  });
  // 12:30 on Wednesday 2026-12-23 in India.
  const noonWed = new Date('2026-12-23T07:00:00Z');
  const line = (dishId: string, quantity: number, unitPaise: number, categoryId = 'mains') => ({
    dishId,
    categoryId,
    quantity,
    unitPaise,
    name: dishId,
  });

  it('price cut: the best one per line, by % or amount, never below zero', () => {
    const { lines, savingsPaise } = applyLineOffers(
      [line('biryani', 2, 24900), line('naan', 1, 4000, 'breads')],
      [
        cut({ name: '₹50 off biryani', amountPaise: 5000, dishIds: ['biryani'] }),
        cut({ name: '10% off mains', percent: 10, categoryIds: ['mains'] }),
        cut({ name: 'Too much', amountPaise: 99999, dishIds: ['naan'] }),
      ],
      noonWed,
    );
    expect(lines.map((l) => [l.name, l.pricePaise, l.offerName])).toEqual([
      ['biryani', 19900, '₹50 off biryani'],
      ['naan', 0, 'Too much'],
    ]);
    expect(savingsPaise).toBe(5000 * 2 + 4000);
  });

  it('buy 2 get 1 free: the cheapest units are free, as their own line', () => {
    const b2g1: OfferRule = {
      ...base,
      id: 'b',
      name: 'Parotta deal',
      kind: 'BUY_X_GET_Y',
      buyQty: 2,
      getQty: 1,
      categoryIds: ['breads'],
    };
    const { lines } = applyLineOffers(
      [line('parotta', 5, 3000, 'breads'), line('kothu', 2, 2500, 'breads')],
      [b2g1],
      noonWed,
    );
    // 7 breads: 2 free, the cheapest (kothu)
    expect(lines.map((l) => [l.name, l.quantity, l.pricePaise, l.free])).toEqual([
      ['parotta', 5, 3000, false],
      ['kothu', 2, 0, true],
    ]);
    const two = applyLineOffers([line('parotta', 2, 3000, 'breads')], [b2g1], noonWed);
    expect(two.lines).toHaveLength(1); // buy 2 alone gets nothing free
  });

  it('dates, weekdays and hours (also across midnight); paused offers never apply', () => {
    const o = cut({ percent: 10, dishIds: ['x'] });
    expect(isOfferLive({ ...o, days: [3] }, noonWed)).toBe(true);
    expect(isOfferLive({ ...o, days: [0, 6] }, noonWed)).toBe(false);
    expect(isOfferLive({ ...o, startTime: '12:00', endTime: '15:00' }, noonWed)).toBe(true);
    expect(isOfferLive({ ...o, startTime: '16:00', endTime: '19:00' }, noonWed)).toBe(false);
    expect(isOfferLive({ ...o, startTime: '22:00', endTime: '13:00' }, noonWed)).toBe(true);
    expect(isOfferLive({ ...o, startsOn: '2026-12-24' }, noonWed)).toBe(false);
    expect(isOfferLive({ ...o, endsOn: '2026-12-22' }, noonWed)).toBe(false);
    expect(isOfferLive({ ...o, isActive: false }, noonWed)).toBe(false);
  });

  it('bill discount above a minimum, capped, and taken before the manual discount and tax', () => {
    const tenOff: OfferRule = {
      ...base,
      id: 'd',
      name: '10% above ₹500',
      kind: 'ORDER_DISCOUNT',
      percent: 10,
      minOrderPaise: 50000,
      maxDiscountPaise: 8000,
    };
    expect(orderDiscountFor(49999, [tenOff], noonWed)).toBeNull();
    expect(orderDiscountFor(60000, [tenOff], noonWed)).toEqual({
      name: '10% above ₹500',
      amountPaise: 6000,
    });
    expect(orderDiscountFor(200000, [tenOff], noonWed)?.amountPaise).toBe(8000);
    // ₹600 − ₹60 offer − 10 % manual (₹54) = ₹486 + 5 % = ₹510.30 → ₹510
    const t = computeBillTotals({
      subtotalPaise: 60000,
      offerDiscountPaise: 6000,
      discount: { kind: 'PERCENT', value: 1000 },
      taxPercent: 5,
      pricesIncludeTax: false,
    });
    expect(t).toMatchObject({ offerDiscountPaise: 6000, discountPaise: 5400, totalPaise: 51000 });
    expect(offerLabel(tenOff)).toBe('10% off on the bill above ₹500 (up to ₹80)');
  });

  it('checks offers that do not fit together', () => {
    expect(offerProblem({ kind: 'PRICE_CUT', dishIds: ['a'] })?.path).toBe('percent');
    expect(offerProblem({ kind: 'PRICE_CUT', percent: 5 })?.path).toBe('dishIds');
    expect(offerProblem({ kind: 'BUY_X_GET_Y', dishIds: ['a'] })?.path).toBe('buyQty');
    expect(offerProblem({ kind: 'ORDER_DISCOUNT', amountPaise: 5, startTime: '10:00' })?.path).toBe(
      'endTime',
    );
    expect(offerProblem({ kind: 'ORDER_DISCOUNT', percent: 5 })).toBeNull();
  });
});
