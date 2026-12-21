import { PAYMENT_MODE_LABEL, ORDER_TYPE_LABEL, type BillDto } from '@scanzaa/shared';
import { formatDateTime } from '@/lib/format';

const money = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
/** 12345 paise → "123.45" (no symbol: columns line up on a receipt). */
const rs = (paise: number) => money.format(paise / 100);
const signed = (paise: number) => (paise < 0 ? `-${rs(-paise)}` : rs(paise));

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
 * The bill as it is printed on a thermal bill printer (80 mm or 58 mm paper) and previewed on screen
 * (SCANZAA.md Prompt 24). Always black on white, whatever the screen theme. Everything on it comes from the
 * bill itself (a snapshot), so a reprint matches the original.
 */
export function BillSlip({ bill, className = '' }: { bill: BillDto; className?: string }) {
  const h = bill.header;
  const gst = bill.taxPercent > 0;
  const half = bill.taxPercent / 2;
  const when = bill.paidAt ?? bill.createdAt;
  return (
    <article
      className={`bill-slip ${bill.paperWidth === 'MM_58' ? 'bill-58' : 'bill-80'} ${className}`}
      aria-label={`Bill ${bill.number}`}
    >
      {bill.status === 'VOID' && <p className="slip-void">VOID</p>}

      <header className="slip-head">
        {h.logoUrl && (
          // A plain <img>: it is printed, so it must not be lazy-loaded or resized by the image optimizer.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={h.logoUrl} alt="" className="slip-logo" />
        )}
        {/* Not an <h2>: the global heading style (one-weight display font) must not touch a printed receipt. */}
        <p className="slip-name" role="heading" aria-level={2}>
          {h.name}
        </p>
        {h.address && <p>{h.address}</p>}
        {h.phone && <p>Ph: {h.phone}</p>}
        {h.gstin && <p>GSTIN: {h.gstin}</p>}
        {h.fssaiNumber && <p>FSSAI Lic. No: {h.fssaiNumber}</p>}
      </header>

      <p className="slip-title">{gst ? 'TAX INVOICE' : 'BILL'}</p>

      <div className="slip-meta">
        <Row left={`Bill No: ${bill.number}`} right="" />
        <Row left={formatDateTime(when)} right="" />
        <Row
          left={bill.isTable ? `Table: ${bill.placeLabel}` : bill.placeLabel}
          right={ORDER_TYPE_LABEL[bill.orderType]}
        />
        {bill.waiterName && <Row left={`Served by: ${bill.waiterName}`} right="" />}
      </div>

      <hr className="slip-rule" />
      <div className="slip-row slip-bold slip-cols">
        <span>Item</span>
        <span className="slip-num">Amount</span>
      </div>
      <hr className="slip-rule" />

      <div className="slip-lines">
        {bill.lines.length === 0 && <p className="slip-center">Nothing on this bill</p>}
        {bill.lines.map((l) => (
          <div key={l.id} className="slip-line">
            <p className="slip-item">{l.name}</p>
            <div className="slip-row">
              <span>
                {l.quantity} × {rs(l.unitPricePaise)}
              </span>
              <span className="slip-num">{rs(l.amountPaise)}</span>
            </div>
          </div>
        ))}
      </div>

      <hr className="slip-rule" />
      <div className="slip-totals">
        <Row left="Subtotal" right={rs(bill.subtotalPaise)} />
        {bill.offer && (
          <Row left={`Offer: ${bill.offer.name}`} right={`-${rs(bill.offer.paise)}`} />
        )}
        {bill.discount && (
          <Row
            left={`Discount${bill.discount.kind === 'PERCENT' ? ` (${bill.discount.value / 100}%)` : ''}`}
            right={`-${rs(bill.discount.paise)}`}
          />
        )}
        {gst && (
          <>
            {bill.pricesIncludeTax && (
              <Row left="Taxable value" right={rs(bill.taxableValuePaise)} />
            )}
            <Row left={`CGST @${half}%`} right={rs(bill.cgstPaise)} />
            <Row left={`SGST @${half}%`} right={rs(bill.sgstPaise)} />
            {bill.pricesIncludeTax && <p className="slip-note">Prices include GST</p>}
          </>
        )}
        {bill.roundOffPaise !== 0 && <Row left="Round off" right={signed(bill.roundOffPaise)} />}
      </div>

      <div className="slip-total">
        <span>TOTAL</span>
        <span className="slip-num">₹ {rs(bill.totalPaise)}</span>
      </div>
      <p className="slip-words">{bill.totalInWords}</p>

      {bill.status === 'PAID' && bill.paymentMode && (
        <p className="slip-paid">Paid by {PAYMENT_MODE_LABEL[bill.paymentMode]}</p>
      )}

      <hr className="slip-rule" />
      <footer className="slip-foot">
        {h.footer && <p>{h.footer}</p>}
        <p>Thank you! Visit again</p>
      </footer>
    </article>
  );
}
