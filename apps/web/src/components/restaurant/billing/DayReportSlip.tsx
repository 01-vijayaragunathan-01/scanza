import {
  ORDER_TYPE_LABEL,
  PAYMENT_MODE_LABEL,
  type DayReportDto,
  type ReportSource,
} from '@scanzaa/shared';
import { formatDateTime } from '@/lib/format';

const SOURCE_LABEL: Record<ReportSource, string> = {
  TABLE: 'Tables (QR and waiter)',
  KIOSK: 'Kiosk',
  COUNTER: 'Counter',
};
const money = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const rs = (paise: number) => money.format(paise / 100);
const signed = (paise: number) => (paise < 0 ? `-${rs(-paise)}` : rs(paise));
/** "18 Dec 2026" from the report's YYYY-MM-DD. */
const dayLabel = (ymd: string) =>
  new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(`${ymd}T00:00:00Z`));

function Row({
  left,
  right,
  bold,
}: {
  left: React.ReactNode;
  right: React.ReactNode;
  bold?: boolean;
}) {
  return (
    <div className={`slip-row${bold ? ' slip-bold' : ''}`}>
      <span>{left}</span>
      <span className="slip-num">{right}</span>
    </div>
  );
}

/**
 * The day-end (closing) report for printing: 80 mm like a bill, or A4 for the accountant (SCANZAA.md Prompt 25).
 * Black on white, whatever the screen theme.
 */
export function DayReportSlip({
  report: r,
  format,
}: {
  report: DayReportDto;
  format: '80' | 'a4';
}) {
  const gst = r.byTaxRate.some((t) => t.taxPercent > 0);
  return (
    <article
      className={`bill-slip report-slip ${format === 'a4' ? 'report-a4' : 'bill-80'}`}
      aria-label={`Day-end report ${r.date}`}
    >
      <header className="slip-head">
        <p className="slip-name" role="heading" aria-level={2}>
          {r.header.name}
        </p>
        {r.header.address && <p>{r.header.address}</p>}
        {r.header.gstin && <p>GSTIN: {r.header.gstin}</p>}
        {r.header.fssaiNumber && <p>FSSAI Lic. No: {r.header.fssaiNumber}</p>}
      </header>
      <p className="slip-title">DAY-END REPORT</p>
      <p className="slip-center slip-bold">{dayLabel(r.date)}</p>
      <p className="slip-center">Printed {formatDateTime(r.generatedAt)}</p>

      <hr className="slip-rule" />
      <div className="slip-totals">
        <Row left="Bills paid" right={String(r.sales.billCount)} />
        <Row left="Sales (before discount)" right={rs(r.sales.subtotalPaise)} />
        {r.sales.discountPaise > 0 && (
          <Row left="Discounts" right={`-${rs(r.sales.discountPaise)}`} />
        )}
        <Row left="Taxable value" right={rs(r.sales.taxableValuePaise)} />
        {gst && (
          <>
            <Row left="CGST" right={rs(r.sales.cgstPaise)} />
            <Row left="SGST" right={rs(r.sales.sgstPaise)} />
          </>
        )}
        {r.sales.roundOffPaise !== 0 && (
          <Row left="Round off" right={signed(r.sales.roundOffPaise)} />
        )}
      </div>
      <div className="slip-total">
        <span>TOTAL SALES</span>
        <span className="slip-num">₹ {rs(r.sales.totalPaise)}</span>
      </div>

      <p className="slip-sub">Collected by</p>
      <div className="slip-totals">
        {r.byPayment.map((p) => (
          <Row
            key={p.mode}
            left={`${PAYMENT_MODE_LABEL[p.mode]} (${p.count})`}
            right={rs(p.totalPaise)}
          />
        ))}
      </div>

      <p className="slip-sub">By where it was ordered</p>
      <div className="slip-totals">
        {r.bySource.map((s) => (
          <Row
            key={s.source}
            left={`${SOURCE_LABEL[s.source]} (${s.count})`}
            right={rs(s.totalPaise)}
          />
        ))}
        {r.byType.map((t) => (
          <Row
            key={t.orderType}
            left={`${ORDER_TYPE_LABEL[t.orderType]} (${t.count})`}
            right={rs(t.totalPaise)}
          />
        ))}
      </div>

      {gst && (
        <>
          <p className="slip-sub">GST by rate</p>
          <div className="slip-totals">
            {r.byTaxRate
              .filter((t) => t.taxPercent > 0)
              .map((t) => (
                <Row
                  key={t.taxPercent}
                  left={`${t.taxPercent}% on ${rs(t.taxableValuePaise)}`}
                  right={rs(t.cgstPaise + t.sgstPaise)}
                />
              ))}
          </div>
        </>
      )}

      <p className="slip-sub">Voided bills</p>
      {r.voided.count === 0 ? (
        <p>None</p>
      ) : (
        <>
          <Row
            left={`${r.voided.count} bill${r.voided.count === 1 ? '' : 's'}`}
            right={rs(r.voided.totalPaise)}
            bold
          />
          {r.voided.bills.map((b) => (
            <div key={b.number} className="slip-line">
              <Row left={`${b.number} · ${b.placeLabel}`} right={rs(b.totalPaise)} />
              <p className="slip-note slip-left">
                {b.wasPaid ? 'Was paid. ' : ''}
                {b.reason}
                {b.by ? ` (${b.by})` : ''}
              </p>
            </div>
          ))}
        </>
      )}

      <p className="slip-sub">Billed, not paid yet</p>
      <Row
        left={`${r.open.count} bill${r.open.count === 1 ? '' : 's'}`}
        right={rs(r.open.totalPaise)}
      />

      {r.items.length > 0 && (
        <>
          <p className="slip-sub">Items sold</p>
          {r.items.map((i) => (
            <Row key={i.name} left={`${i.name} × ${i.quantity}`} right={rs(i.amountPaise)} />
          ))}
        </>
      )}

      <hr className="slip-rule" />
      <footer className="slip-foot">
        <p>End of report</p>
      </footer>
    </article>
  );
}
