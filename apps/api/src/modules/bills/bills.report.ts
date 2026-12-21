import {
  formatBillNumber,
  PaymentMode,
  type DayReportDto,
  type ReportSource,
} from '@scanzaa/shared';
import { prisma } from '../../lib/prisma';
import { istDateString } from '../../utils/time';
import { loadSettings, makeHeader } from './bills.service';

const MODES = Object.values(PaymentMode);
const SOURCES: ReportSource[] = ['TABLE', 'KIOSK', 'COUNTER'];
const MAX_BILLS = 5000;

/**
 * GET /restaurants/:rid/bills/report?date= — the closing report of one IST day (Prompt 25).
 * Sales are bills marked paid that day (by payment time) that are not voided; voids count on the day they were
 * voided; "open" is what was billed that day and is still unpaid.
 */
export async function dayReport(restaurantId: string, date?: string): Promise<DayReportDto> {
  const day = date ?? istDateString();
  const start = new Date(`${day}T00:00:00+05:30`);
  const end = new Date(start.getTime() + 86_400_000);
  const within = { gte: start, lt: end };

  const [settings, bills] = await Promise.all([
    loadSettings(prisma, restaurantId),
    prisma.bill.findMany({
      where: {
        restaurantId,
        OR: [
          { status: 'PAID', paidAt: within },
          { status: 'VOID', voidedAt: within },
          { status: 'OPEN', createdAt: within },
        ],
      },
      take: MAX_BILLS,
      orderBy: { createdAt: 'asc' },
      select: {
        billPrefix: true,
        financialYear: true,
        billNumber: true,
        status: true,
        sessionId: true,
        order: { select: { source: true } },
        orderType: true,
        placeLabel: true,
        taxPercent: true,
        pricesIncludeTax: true,
        subtotalPaise: true,
        discountPaise: true,
        offerDiscountPaise: true,
        cgstPaise: true,
        sgstPaise: true,
        taxPaise: true,
        roundOffPaise: true,
        totalPaise: true,
        paymentMode: true,
        paidAt: true,
        voidReason: true,
        voidedBy: { select: { name: true } },
        items: { select: { name: true, quantity: true, amountPaise: true } },
      },
    }),
  ]);

  const paid = bills.filter((b) => b.status === 'PAID');
  const voided = bills.filter((b) => b.status === 'VOID');
  const open = bills.filter((b) => b.status === 'OPEN');
  const taxable = (b: (typeof bills)[number]) =>
    b.subtotalPaise -
    b.offerDiscountPaise -
    b.discountPaise -
    (b.pricesIncludeTax ? b.taxPaise : 0);
  const sum = <T>(rows: T[], f: (r: T) => number) => rows.reduce((n, r) => n + f(r), 0);
  const split = (rows: typeof bills) => ({
    count: rows.length,
    totalPaise: sum(rows, (b) => b.totalPaise),
  });

  const sourceOf = (b: (typeof bills)[number]): ReportSource => {
    if (b.sessionId) return 'TABLE';
    return b.order?.source === 'KIOSK' ? 'KIOSK' : 'COUNTER';
  };

  const rates = new Map<
    number,
    { taxableValuePaise: number; cgstPaise: number; sgstPaise: number }
  >();
  for (const b of paid) {
    const r = rates.get(b.taxPercent) ?? { taxableValuePaise: 0, cgstPaise: 0, sgstPaise: 0 };
    r.taxableValuePaise += taxable(b);
    r.cgstPaise += b.cgstPaise;
    r.sgstPaise += b.sgstPaise;
    rates.set(b.taxPercent, r);
  }
  const items = new Map<string, { quantity: number; amountPaise: number }>();
  for (const b of paid) {
    for (const i of b.items) {
      const row = items.get(i.name) ?? { quantity: 0, amountPaise: 0 };
      row.quantity += i.quantity;
      row.amountPaise += i.amountPaise;
      items.set(i.name, row);
    }
  }
  const h = makeHeader(settings);

  return {
    date: day,
    generatedAt: new Date().toISOString(),
    header: {
      name: h.name,
      address: h.address,
      phone: h.phone,
      gstin: h.gstin,
      fssaiNumber: h.fssaiNumber,
    },
    sales: {
      billCount: paid.length,
      subtotalPaise: sum(paid, (b) => b.subtotalPaise),
      // Manual discounts and whole-bill offers (price cuts are already in the dish prices).
      discountPaise: sum(paid, (b) => b.discountPaise + b.offerDiscountPaise),
      taxableValuePaise: sum(paid, taxable),
      cgstPaise: sum(paid, (b) => b.cgstPaise),
      sgstPaise: sum(paid, (b) => b.sgstPaise),
      roundOffPaise: sum(paid, (b) => b.roundOffPaise),
      totalPaise: sum(paid, (b) => b.totalPaise),
    },
    byPayment: MODES.map((mode) => ({
      mode,
      ...split(paid.filter((b) => b.paymentMode === mode)),
    })),
    bySource: SOURCES.map((source) => ({
      source,
      ...split(paid.filter((b) => sourceOf(b) === source)),
    })),
    byType: (['DINE_IN', 'TAKEAWAY'] as const).map((orderType) => ({
      orderType,
      ...split(paid.filter((b) => b.orderType === orderType)),
    })),
    byTaxRate: [...rates.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([taxPercent, r]) => ({ taxPercent, ...r })),
    voided: {
      count: voided.length,
      totalPaise: sum(voided, (b) => b.totalPaise),
      bills: voided.slice(0, 50).map((b) => ({
        number: formatBillNumber(b.billPrefix, b.financialYear, b.billNumber),
        placeLabel: b.placeLabel,
        totalPaise: b.totalPaise,
        reason: b.voidReason,
        by: b.voidedBy?.name ?? null,
        wasPaid: b.paidAt !== null,
      })),
    },
    open: split(open),
    items: [...items.entries()]
      .map(([name, r]) => ({ name, ...r }))
      .sort(
        (a, b) =>
          b.quantity - a.quantity || b.amountPaise - a.amountPaise || a.name.localeCompare(b.name),
      )
      .slice(0, 25),
  };
}
