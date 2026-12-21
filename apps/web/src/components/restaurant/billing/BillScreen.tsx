'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Banknote,
  CreditCard,
  Landmark,
  Percent,
  Plus,
  Printer,
  Smartphone,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  amountInWords,
  ORDER_TYPE_LABEL,
  PAYMENT_MODE_LABEL,
  Permission,
  type AddBillItemInput,
  type BillDto,
  type PaymentMode,
  type SetDiscountInput,
} from '@scanzaa/shared';
import { PageHeader } from '@/components/dashboard/ComingSoon';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { Skeleton } from '@/components/ui/Skeleton';
import { Textarea } from '@/components/ui/Textarea';
import { apiDelete, apiGet, apiPost, apiPut, getErrorMessage } from '@/lib/api';
import { usePermission } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { formatDateTime, formatPrice, plural } from '@/lib/format';
import { useSocketEvent, useSocketRoom } from '@/lib/socket';
import { toast } from '@/lib/toast';
import { BillSlip } from './BillSlip';
import { billKey, billsKey } from './keys';

const STATUS: Record<BillDto['status'], { label: string; tone: BadgeTone }> = {
  OPEN: { label: 'Not paid yet', tone: 'warning' },
  PAID: { label: 'Paid', tone: 'success' },
  VOID: { label: 'Voided', tone: 'danger' },
};
const MODES: { mode: PaymentMode; icon: typeof Banknote }[] = [
  { mode: 'CASH', icon: Banknote },
  { mode: 'UPI', icon: Smartphone },
  { mode: 'CARD', icon: CreditCard },
  { mode: 'OTHER', icon: Landmark },
];

/** /r/[restaurantId]/billing/[billId] — one bill: edit it, print it, settle it (SCANZAA.md Prompt 24). */
export function BillScreen({
  restaurantId,
  billId,
  autoPrint = false,
}: {
  restaurantId: string;
  billId: string;
  /** Opened by "Create bill & print" (Prompt 25): print as soon as the bill is on screen. */
  autoPrint?: boolean;
}) {
  const qc = useQueryClient();
  const base = `/restaurants/${restaurantId}/bills/${billId}`;
  const canAdjust = usePermission(Permission.BILLING_ADJUST, restaurantId);
  const key = billKey(restaurantId, billId);
  const query = useQuery({ queryKey: key, queryFn: () => apiGet<BillDto>(base) });
  const bill = query.data;

  // Live: orders and bills change while the bill is open (more food ordered, another cashier edits it).
  useSocketRoom('join:restaurant', { restaurantId });
  const refresh = () => void qc.invalidateQueries({ queryKey: key });
  useSocketEvent('order:created', refresh);
  useSocketEvent('order:updated', refresh);
  useSocketEvent('bill:updated', (e) => {
    if (e.billId === billId) refresh();
  });

  const apply = (b: BillDto) => {
    qc.setQueryData(key, b);
    void qc.invalidateQueries({ queryKey: billsKey(restaurantId) });
  };
  const onError = (err: unknown) => toast.error(err);

  const [printCopy, setPrintCopy] = useState(false);
  useEffect(() => setPrintCopy(true), []);

  const print = useMutation({
    mutationFn: () => apiPost<BillDto>(`${base}/print`),
    onSuccess: (b) => {
      apply(b);
      // Let React draw the refreshed print copy, then open the print dialog.
      requestAnimationFrame(() => setTimeout(() => window.print(), 60));
    },
    onError,
  });
  const autoPrinted = useRef(false);
  useEffect(() => {
    if (autoPrint && bill && bill.status !== 'VOID' && printCopy && !autoPrinted.current) {
      autoPrinted.current = true;
      print.mutate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the bill first arrives
  }, [autoPrint, bill?.id, printCopy]);
  const [payOpen, setPayOpen] = useState(false);
  const [mode, setMode] = useState<PaymentMode>('CASH');
  const pay = useMutation({
    mutationFn: () => apiPost<BillDto>(`${base}/pay`, { paymentMode: mode }),
    onSuccess: (b) => {
      apply(b);
      setPayOpen(false);
      toast.success(
        b.isTable
          ? `Paid by ${PAYMENT_MODE_LABEL[mode]}. ${b.placeLabel} is free again.`
          : `Paid by ${PAYMENT_MODE_LABEL[mode]}`,
      );
    },
    onError,
  });
  const [voidOpen, setVoidOpen] = useState(false);
  const [voidReason, setVoidReason] = useState('');
  const voidIt = useMutation({
    mutationFn: () => apiPost<BillDto>(`${base}/void`, { reason: voidReason.trim() }),
    onSuccess: (b) => {
      apply(b);
      setVoidOpen(false);
      setVoidReason('');
      toast.success('Bill voided');
    },
    onError,
  });
  const addItem = useMutation({
    mutationFn: (body: AddBillItemInput) => apiPost<BillDto>(`${base}/items`, body),
    onSuccess: apply,
    onError,
  });
  const removeItem = useMutation({
    mutationFn: (itemId: string) => apiDelete<BillDto>(`${base}/items/${itemId}`),
    onSuccess: apply,
    onError,
  });
  const setDiscount = useMutation({
    mutationFn: (body: SetDiscountInput) => apiPut<BillDto>(`${base}/discount`, body),
    onSuccess: apply,
    onError,
  });
  const clearDiscount = useMutation({
    mutationFn: () => apiDelete<BillDto>(`${base}/discount`),
    onSuccess: apply,
    onError,
  });

  if (query.isPending) {
    return (
      <div className="grid gap-6 lg:grid-cols-[1fr_auto]">
        <Skeleton className="h-96 rounded-2xl" />
        <Skeleton className="h-96 w-80 rounded-2xl" />
      </div>
    );
  }
  if (query.isError || !bill) {
    return (
      <EmptyState
        title="Couldn’t open this bill"
        description={getErrorMessage(query.error)}
        action={
          <Button variant="outline" asChild>
            <Link href={`/r/${restaurantId}/billing`}>Back to billing</Link>
          </Button>
        }
      />
    );
  }

  const open = bill.status === 'OPEN';
  const status = STATUS[bill.status];
  const blocked = bill.isTable && bill.ordersInProgress > 0;

  return (
    <>
      <PageHeader
        title={`Bill ${bill.placeLabel}`}
        description={`${bill.number} · ${ORDER_TYPE_LABEL[bill.orderType]}${bill.waiterName ? ` · served by ${bill.waiterName}` : ''}`}
        actions={
          <>
            <Badge tone={status.tone}>{status.label}</Badge>
            <Button variant="outline" asChild>
              <Link href={`/r/${restaurantId}/billing`}>
                <ArrowLeft aria-hidden /> All bills
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_auto]">
        <div className="space-y-5">
          {open && blocked && (
            <p
              role="status"
              className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200"
            >
              {plural(bill.ordersInProgress, 'order')} still being prepared or served. You can print
              the bill now, but it can be marked paid only after they are served or cancelled.
            </p>
          )}
          {bill.status === 'VOID' && (
            <p
              role="status"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300"
            >
              Voided{bill.voidedBy ? ` by ${bill.voidedBy.name}` : ''}
              {bill.voidedAt ? ` on ${formatDateTime(bill.voidedAt)}` : ''}: {bill.voidReason}
            </p>
          )}

          <section className="rounded-2xl border border-line bg-card p-5 shadow-card sm:p-6">
            <h2 className="font-heading text-2xl text-ink">Items</h2>
            {bill.lines.length === 0 ? (
              <p className="mt-3 text-sm text-muted">
                Nothing on this bill. Its orders were cancelled.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-line">
                {bill.lines.map((l) => (
                  <li key={l.id} className="flex items-center gap-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-ink">
                        {l.name}
                        {l.isCustom && (
                          <span className="ml-2 text-xs font-normal text-muted">
                            added at counter
                          </span>
                        )}
                      </p>
                      <p className="text-sm text-muted">
                        {l.quantity} × {formatPrice(l.unitPricePaise)}
                      </p>
                    </div>
                    <p className="font-medium tabular-nums text-ink">
                      {formatPrice(l.amountPaise)}
                    </p>
                    {open && canAdjust && l.isCustom && (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Remove ${l.name}`}
                        loading={removeItem.isPending && removeItem.variables === l.id}
                        onClick={() => removeItem.mutate(l.id)}
                      >
                        <Trash2 />
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {open && canAdjust && (
              <AddItemForm busy={addItem.isPending} onAdd={(b) => addItem.mutate(b)} />
            )}
          </section>

          <section className="rounded-2xl border border-line bg-card p-5 shadow-card sm:p-6">
            <h2 className="font-heading text-2xl text-ink">Totals</h2>
            <dl className="mt-3 space-y-1.5 text-sm">
              <Line label="Subtotal" value={formatPrice(bill.subtotalPaise)} />
              {bill.offer && (
                <Line
                  label={`Offer · ${bill.offer.name}`}
                  value={`−${formatPrice(bill.offer.paise)}`}
                />
              )}
              {bill.discount && (
                <Line
                  label={`Discount${bill.discount.kind === 'PERCENT' ? ` (${bill.discount.value / 100}%)` : ''} · ${bill.discount.reason ?? ''}`}
                  value={`−${formatPrice(bill.discount.paise)}`}
                />
              )}
              {bill.taxPercent > 0 && (
                <>
                  <Line
                    label={`CGST ${bill.taxPercent / 2}%`}
                    value={formatPrice(bill.cgstPaise)}
                  />
                  <Line
                    label={`SGST ${bill.taxPercent / 2}%`}
                    value={formatPrice(bill.sgstPaise)}
                  />
                  {bill.pricesIncludeTax && (
                    <p className="text-xs text-muted">Prices include GST, shown for the bill.</p>
                  )}
                </>
              )}
              {bill.roundOffPaise !== 0 && (
                <Line
                  label="Round off"
                  value={`${bill.roundOffPaise < 0 ? '−' : '+'}${formatPrice(Math.abs(bill.roundOffPaise))}`}
                />
              )}
              <div className="flex items-baseline justify-between border-t border-line pt-3">
                <dt className="text-base font-semibold text-ink">Total</dt>
                <dd className="font-heading text-4xl tabular-nums text-ink">
                  {formatPrice(bill.totalPaise)}
                </dd>
              </div>
              <p className="text-xs text-muted">{amountInWords(bill.totalPaise)}</p>
            </dl>

            {open && canAdjust && (
              <DiscountEditor
                bill={bill}
                busy={setDiscount.isPending || clearDiscount.isPending}
                onSet={(b) => setDiscount.mutate(b)}
                onClear={() => clearDiscount.mutate()}
              />
            )}
          </section>

          <section className="rounded-2xl border border-line bg-card p-5 shadow-card sm:p-6">
            {bill.status === 'PAID' && bill.paymentMode && (
              <p className="mb-4 text-sm text-ink">
                Paid by <strong>{PAYMENT_MODE_LABEL[bill.paymentMode]}</strong>
                {bill.paidAt ? ` on ${formatDateTime(bill.paidAt)}` : ''}
                {bill.paidBy ? ` · recorded by ${bill.paidBy.name}` : ''}
              </p>
            )}
            <div className="flex flex-wrap gap-3">
              {bill.status !== 'VOID' && (
                <Button
                  variant={open ? 'outline' : 'primary'}
                  size="lg"
                  loading={print.isPending}
                  onClick={() => print.mutate()}
                >
                  <Printer aria-hidden /> {bill.printedCount > 0 ? 'Print again' : 'Print bill'}
                </Button>
              )}
              {open && (
                <Button
                  size="lg"
                  disabled={blocked || bill.lines.length === 0}
                  onClick={() => setPayOpen(true)}
                >
                  Mark paid · {formatPrice(bill.totalPaise)}
                </Button>
              )}
              {bill.status !== 'VOID' && canAdjust && (
                <Button variant="ghost" size="lg" onClick={() => setVoidOpen(true)}>
                  Void bill
                </Button>
              )}
            </div>
            <p className="mt-3 text-xs text-muted">
              {bill.printedCount > 0 ? `Printed ${plural(bill.printedCount, 'time')}. ` : ''}
              Scanzaa only records how the guest paid: collect the money yourself (cash, GPay,
              card).
            </p>
          </section>
        </div>

        <aside aria-label="Bill preview" className="lg:sticky lg:top-24">
          <p className="mb-2 text-center text-xs text-muted">
            Preview · {bill.paperWidth === 'MM_58' ? '58 mm' : '80 mm'} paper
          </p>
          <div className="overflow-x-auto rounded-xl bg-neutral-200 p-4 shadow-inner dark:bg-neutral-800">
            <BillSlip bill={bill} className="shadow-pop" />
          </div>
        </aside>
      </div>

      {/* What the printer gets: this copy lives straight under <body>, and printing hides everything else. */}
      {printCopy &&
        createPortal(
          <>
            <style>{'@media print { @page { margin: 0; } }'}</style>
            <div className="print-bill">
              <BillSlip bill={bill} />
            </div>
          </>,
          document.body,
        )}

      <Modal
        open={payOpen}
        onClose={() => setPayOpen(false)}
        title="How did the guest pay?"
        description="Collect the money yourself; this only records how it was paid."
        footer={
          <>
            <Button variant="outline" onClick={() => setPayOpen(false)}>
              Cancel
            </Button>
            <Button loading={pay.isPending} onClick={() => pay.mutate()}>
              Mark paid · {formatPrice(bill.totalPaise)}
            </Button>
          </>
        }
      >
        <div role="radiogroup" aria-label="Payment method" className="grid grid-cols-2 gap-3">
          {MODES.map(({ mode: m, icon: Icon }) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              onClick={() => setMode(m)}
              className={cn(
                'flex h-20 flex-col items-center justify-center gap-1.5 rounded-xl border text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600',
                mode === m
                  ? 'border-brand-600 bg-brand-50 text-brand-800 ring-2 ring-brand-200 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-500/30'
                  : 'border-line bg-card text-ink hover:border-brand-500',
              )}
            >
              <Icon className="size-6" aria-hidden />
              {PAYMENT_MODE_LABEL[m]}
            </button>
          ))}
        </div>
        {bill.isTable && (
          <p className="mt-4 text-sm text-muted">
            {bill.placeLabel} will be marked free for the next guests.
          </p>
        )}
      </Modal>

      <Modal
        open={voidOpen}
        onClose={() => setVoidOpen(false)}
        title={`Void bill ${bill.number}?`}
        description={
          bill.status === 'PAID'
            ? 'This bill is already paid. Voiding keeps its number and marks it cancelled.'
            : 'The bill keeps its number and is marked cancelled. You can bill the table again afterwards.'
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setVoidOpen(false)}>
              Keep bill
            </Button>
            <Button
              variant="danger"
              loading={voidIt.isPending}
              disabled={voidReason.trim().length < 3}
              onClick={() => voidIt.mutate()}
            >
              Void bill
            </Button>
          </>
        }
      >
        <Textarea
          label="Reason"
          value={voidReason}
          onChange={(e) => setVoidReason(e.target.value)}
          rows={2}
          maxLength={200}
          placeholder="e.g. Billed the wrong table"
        />
      </Modal>
    </>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted">{label}</dt>
      <dd className="tabular-nums text-ink">{value}</dd>
    </div>
  );
}

/** A custom line at the counter: "Water bottle", 1 × ₹20 (Owner, Manager). */
function AddItemForm({ busy, onAdd }: { busy: boolean; onAdd: (b: AddBillItemInput) => void }) {
  const [name, setName] = useState('');
  const [qty, setQty] = useState('1');
  const [price, setPrice] = useState('');
  const amount = Number(price);
  const valid =
    name.trim().length > 0 &&
    Number.isFinite(amount) &&
    amount >= 0 &&
    price !== '' &&
    Number(qty) >= 1;
  return (
    <form
      className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-[1fr_5rem_7rem_auto] sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        onAdd({
          name: name.trim(),
          quantity: Math.floor(Number(qty)),
          unitPricePaise: Math.round(amount * 100),
        });
        setName('');
        setQty('1');
        setPrice('');
      }}
    >
      <Input
        label="Add an item"
        placeholder="e.g. Water bottle"
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={60}
      />
      <Input
        label="Qty"
        type="number"
        min={1}
        max={99}
        value={qty}
        onChange={(e) => setQty(e.target.value)}
      />
      <Input
        label="Price"
        type="number"
        min={0}
        step="0.01"
        inputMode="decimal"
        leading="₹"
        value={price}
        onChange={(e) => setPrice(e.target.value)}
      />
      <Button type="submit" variant="outline" disabled={!valid} loading={busy}>
        <Plus aria-hidden /> Add
      </Button>
    </form>
  );
}

/** Percentage or amount off the bill, with a reason (Owner, Manager). */
function DiscountEditor({
  bill,
  busy,
  onSet,
  onClear,
}: {
  bill: BillDto;
  busy: boolean;
  onSet: (b: SetDiscountInput) => void;
  onClear: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [kind, setKind] = useState<'PERCENT' | 'AMOUNT'>('PERCENT');
  const [value, setValue] = useState('');
  const [reason, setReason] = useState('');
  const n = Number(value);
  const valid =
    value !== '' &&
    Number.isFinite(n) &&
    n > 0 &&
    reason.trim().length >= 2 &&
    (kind === 'PERCENT' ? n <= 100 : n * 100 <= bill.subtotalPaise);

  if (!editing) {
    return (
      <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
        <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
          <Percent aria-hidden /> {bill.discount ? 'Change discount' : 'Add discount'}
        </Button>
        {bill.discount && (
          <Button variant="ghost" size="sm" loading={busy} onClick={onClear}>
            Remove discount
          </Button>
        )}
      </div>
    );
  }
  return (
    <form
      className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-[8rem_8rem_1fr_auto] sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        onSet({
          ...(kind === 'PERCENT'
            ? { percent: Math.round(n * 100) / 100 }
            : { amountPaise: Math.round(n * 100) }),
          reason: reason.trim(),
        });
        setEditing(false);
        setValue('');
        setReason('');
      }}
    >
      <Select
        label="Discount"
        value={kind}
        onChange={(e) => setKind(e.target.value as 'PERCENT' | 'AMOUNT')}
        options={[
          { value: 'PERCENT', label: 'Percent (%)' },
          { value: 'AMOUNT', label: 'Amount (₹)' },
        ]}
      />
      <Input
        label={kind === 'PERCENT' ? 'Percent' : 'Amount'}
        type="number"
        min={0}
        step="0.01"
        inputMode="decimal"
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <Input
        label="Reason"
        placeholder="e.g. Regular guest"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        maxLength={120}
      />
      <div className="flex gap-2">
        <Button type="submit" disabled={!valid} loading={busy}>
          Apply
        </Button>
        <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
