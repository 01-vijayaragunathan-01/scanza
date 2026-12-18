'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ArrowLeft, Printer } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ORDER_TYPE_LABEL,
  PAYMENT_MODE_LABEL,
  type DayReportDto,
  type ReportSource,
} from '@scanzaa/shared';
import { PageHeader } from '@/components/dashboard/ComingSoon';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/Skeleton';
import { apiGet, getErrorMessage } from '@/lib/api';
import { formatPrice, plural, todayIst } from '@/lib/format';
import { DayReportSlip } from './DayReportSlip';

const SOURCE_LABEL: Record<ReportSource, string> = {
  TABLE: 'Tables (QR and waiter)',
  KIOSK: 'Kiosk',
  COUNTER: 'Counter',
};

type Format = '80' | 'a4';

/** /r/[restaurantId]/billing/report — the day's closing report, printable on 80 mm or A4 (Prompt 25). */
export function DayReport({ restaurantId }: { restaurantId: string }) {
  const [date, setDate] = useState(todayIst());
  const query = useQuery({
    queryKey: ['r', restaurantId, 'bill-lists', 'report', date],
    queryFn: () =>
      apiGet<DayReportDto>(`/restaurants/${restaurantId}/bills/report`, { params: { date } }),
    placeholderData: keepPreviousData,
    refetchInterval: date === todayIst() ? 60_000 : false,
  });
  const r = query.data;

  // Printing: the chosen layout is mounted under <body> only while the print dialog is open.
  const [printing, setPrinting] = useState<Format | null>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(null);
    window.addEventListener('afterprint', done);
    const t = setTimeout(() => window.print(), 80); // after React has drawn the print copy
    return () => {
      clearTimeout(t);
      window.removeEventListener('afterprint', done);
    };
  }, [printing]);

  const gst = r ? r.sales.cgstPaise + r.sales.sgstPaise : 0;

  return (
    <>
      <PageHeader
        title="Day-end report"
        description="What was sold and collected on a day. Print it at closing time."
        actions={
          <Button variant="outline" asChild>
            <Link href={`/r/${restaurantId}/billing`}>
              <ArrowLeft aria-hidden /> Billing
            </Link>
          </Button>
        }
      />

      <div className="mb-6 flex flex-wrap items-end gap-3">
        <Input
          label="Day"
          type="date"
          value={date}
          max={todayIst()}
          onChange={(e) => e.target.value && setDate(e.target.value)}
          wrapperClassName="w-44"
        />
        <Button variant="outline" disabled={!r} onClick={() => setPrinting('80')}>
          <Printer aria-hidden /> Print 80 mm
        </Button>
        <Button variant="outline" disabled={!r} onClick={() => setPrinting('a4')}>
          <Printer aria-hidden /> Print A4
        </Button>
      </div>

      {query.isPending ? (
        <Skeleton className="h-96 rounded-2xl" />
      ) : query.isError || !r ? (
        <EmptyState
          title="Couldn’t load the report"
          description={getErrorMessage(query.error)}
          action={
            <Button variant="outline" onClick={() => void query.refetch()}>
              Try again
            </Button>
          }
        />
      ) : (
        <div className="space-y-6">
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile
              label="Total sales"
              value={formatPrice(r.sales.totalPaise)}
              note={plural(r.sales.billCount, 'bill')}
              big
            />
            <Tile label="GST collected" value={formatPrice(gst)} note="CGST + SGST" />
            <Tile label="Discounts" value={formatPrice(r.sales.discountPaise)} note="given today" />
            <Tile
              label="Not paid yet"
              value={formatPrice(r.open.totalPaise)}
              note={plural(r.open.count, 'open bill')}
            />
          </dl>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="Collected by">
              <Rows
                rows={r.byPayment.map((p) => [
                  `${PAYMENT_MODE_LABEL[p.mode]} · ${plural(p.count, 'bill')}`,
                  p.totalPaise,
                ])}
              />
            </Card>
            <Card title="Where it was ordered">
              <Rows
                rows={[
                  ...r.bySource.map(
                    (s) =>
                      [`${SOURCE_LABEL[s.source]} · ${plural(s.count, 'bill')}`, s.totalPaise] as [
                        string,
                        number,
                      ],
                  ),
                  ...r.byType.map(
                    (t) =>
                      [
                        `${ORDER_TYPE_LABEL[t.orderType]} · ${plural(t.count, 'bill')}`,
                        t.totalPaise,
                      ] as [string, number],
                  ),
                ]}
                splitAfter={r.bySource.length}
              />
            </Card>
            <Card title="Totals">
              <Rows
                rows={[
                  ['Sales before discount', r.sales.subtotalPaise],
                  ['Discounts', -r.sales.discountPaise || 0],
                  ['Taxable value', r.sales.taxableValuePaise],
                  ['CGST', r.sales.cgstPaise],
                  ['SGST', r.sales.sgstPaise],
                  ['Round off', r.sales.roundOffPaise],
                  ['Total', r.sales.totalPaise],
                ]}
                boldLast
              />
              {r.byTaxRate.filter((t) => t.taxPercent > 0).length > 1 && (
                <p className="mt-3 text-xs text-muted">
                  By rate:{' '}
                  {r.byTaxRate
                    .filter((t) => t.taxPercent > 0)
                    .map((t) => `${t.taxPercent}% on ${formatPrice(t.taxableValuePaise)}`)
                    .join(' · ')}
                </p>
              )}
            </Card>
            <Card title={`Voided bills (${r.voided.count})`}>
              {r.voided.count === 0 ? (
                <p className="text-sm text-muted">None.</p>
              ) : (
                <ul className="divide-y divide-line text-sm">
                  {r.voided.bills.map((b) => (
                    <li key={b.number} className="py-2">
                      <div className="flex justify-between gap-3">
                        <span className="font-medium text-ink">
                          {b.number} · {b.placeLabel}
                        </span>
                        <span className="tabular-nums">{formatPrice(b.totalPaise)}</span>
                      </div>
                      <p className="text-xs text-muted">
                        {b.wasPaid ? 'Was paid. ' : ''}
                        {b.reason}
                        {b.by ? ` · ${b.by}` : ''}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <Card title="Items sold">
            {r.items.length === 0 ? (
              <p className="text-sm text-muted">Nothing was sold on this day.</p>
            ) : (
              <table className="w-full text-sm">
                <caption className="sr-only">Items sold, best sellers first</caption>
                <thead>
                  <tr className="text-left text-xs text-muted">
                    <th scope="col" className="pb-2 font-medium">
                      Item
                    </th>
                    <th scope="col" className="pb-2 text-right font-medium">
                      Qty
                    </th>
                    <th scope="col" className="pb-2 text-right font-medium">
                      Amount
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {r.items.map((i) => (
                    <tr key={i.name}>
                      <td className="py-2 text-ink">{i.name}</td>
                      <td className="py-2 text-right tabular-nums">{i.quantity}</td>
                      <td className="py-2 text-right tabular-nums">{formatPrice(i.amountPaise)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>
      )}

      {mounted &&
        printing &&
        r &&
        createPortal(
          <>
            <style>
              {printing === 'a4'
                ? '@media print { @page { size: A4; margin: 12mm; } }'
                : '@media print { @page { margin: 0; } }'}
            </style>
            <div className="print-bill">
              <DayReportSlip report={r} format={printing} />
            </div>
          </>,
          document.body,
        )}
    </>
  );
}

function Tile({
  label,
  value,
  note,
  big,
}: {
  label: string;
  value: string;
  note: string;
  big?: boolean;
}) {
  return (
    <div className="rounded-2xl border border-line bg-card p-4 shadow-card">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`font-heading tabular-nums text-ink ${big ? 'text-4xl' : 'text-3xl'}`}>
        {value}
      </dd>
      <dd className="text-xs text-muted">{note}</dd>
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-card p-5 shadow-card">
      <h2 className="font-heading text-2xl text-ink">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** Label / amount rows; `splitAfter` draws a rule after that many rows, `boldLast` stresses the final one. */
function Rows({
  rows,
  splitAfter,
  boldLast,
}: {
  rows: [string, number][];
  splitAfter?: number;
  boldLast?: boolean;
}) {
  return (
    <dl className="space-y-1.5 text-sm">
      {rows.map(([label, paise], i) => (
        <div
          key={label}
          className={`flex justify-between gap-4 ${splitAfter === i ? 'border-t border-line pt-2' : ''} ${boldLast && i === rows.length - 1 ? 'border-t border-line pt-2 font-semibold text-ink' : ''}`}
        >
          <dt className="text-muted">{label}</dt>
          <dd className="tabular-nums text-ink">
            {paise < 0 ? `−${formatPrice(-paise)}` : formatPrice(paise)}
          </dd>
        </div>
      ))}
    </dl>
  );
}
