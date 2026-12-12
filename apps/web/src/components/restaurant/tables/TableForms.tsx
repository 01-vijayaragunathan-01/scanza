'use client';

import { useEffect } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { BULK_TABLES_MAX, tableLabelSchema, type TableDto } from '@scanzaa/shared';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Switch } from '@/components/ui/Switch';

const seats = z
  .number({ error: 'Enter a number' })
  .int('Whole seats only')
  .min(1, 'At least 1')
  .max(50, 'At most 50');

const tableSchema = z.object({ label: tableLabelSchema, seats, isActive: z.boolean() });
export type TableFormValues = z.infer<typeof tableSchema>;

/** Add or edit one table. */
export function TableModal({
  open,
  table,
  busy,
  onClose,
  onSubmit,
}: {
  open: boolean;
  /** null = new table */
  table: TableDto | null;
  busy: boolean;
  onClose: () => void;
  onSubmit: (values: TableFormValues) => void;
}) {
  const { register, handleSubmit, reset, watch, setValue, formState } = useForm<TableFormValues>({
    resolver: zodResolver(tableSchema) as Resolver<TableFormValues>,
    defaultValues: { label: '', seats: 4, isActive: true },
  });
  useEffect(() => {
    if (open) {
      reset(
        table
          ? { label: table.label, seats: table.seats, isActive: table.isActive }
          : { label: '', seats: 4, isActive: true },
      );
    }
  }, [open, table, reset]);
  const isActive = watch('isActive');

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={table ? `Edit ${table.label}` : 'Add a table'}
      description={table ? 'Renaming keeps the same QR code.' : 'It gets its own QR code.'}
      size="sm"
      closeOnBackdrop={false}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="table-form" loading={busy}>
            {table ? 'Save' : 'Add table'}
          </Button>
        </>
      }
    >
      <form
        id="table-form"
        noValidate
        onSubmit={(e) => void handleSubmit(onSubmit)(e)}
        className="flex flex-col gap-4"
      >
        <Input
          label="Label"
          required
          placeholder="T1, Rooftop 3…"
          autoComplete="off"
          maxLength={20}
          error={formState.errors.label?.message}
          data-autofocus
          {...register('label')}
        />
        <Input
          label="Seats"
          type="number"
          min={1}
          max={50}
          error={formState.errors.seats?.message}
          {...register('seats', { valueAsNumber: true })}
        />
        {table && (
          <Switch
            checked={isActive}
            onCheckedChange={(v) => setValue('isActive', v, { shouldDirty: true })}
            label="In use"
            description="Off: its QR code stops taking orders and it leaves the waiter’s grid."
          />
        )}
      </form>
    </Modal>
  );
}

const bulkSchema = z
  .object({
    prefix: z
      .string()
      .max(10, 'At most 10 characters')
      .regex(/^(?! )[\p{L}\p{N} _#./-]*$/u, 'Use letters, numbers, spaces and - _ # . /'),
    from: z.number({ error: 'Enter a number' }).int().min(0).max(9999),
    to: z.number({ error: 'Enter a number' }).int().min(0).max(9999),
    seats,
  })
  .refine((v) => v.to >= v.from, { message: 'Must be at least “From”', path: ['to'] })
  .refine((v) => v.to - v.from < BULK_TABLES_MAX, {
    message: `At most ${BULK_TABLES_MAX} tables at once`,
    path: ['to'],
  });
export type BulkFormValues = z.infer<typeof bulkSchema>;

/** Add T1…T20 in one go; labels that already exist are skipped by the API. */
export function BulkTablesModal({
  open,
  busy,
  onClose,
  onSubmit,
}: {
  open: boolean;
  busy: boolean;
  onClose: () => void;
  onSubmit: (values: BulkFormValues) => void;
}) {
  const { register, handleSubmit, reset, watch, formState } = useForm<BulkFormValues>({
    resolver: zodResolver(bulkSchema) as Resolver<BulkFormValues>,
    defaultValues: { prefix: 'T', from: 1, to: 10, seats: 4 },
    mode: 'onChange',
  });
  useEffect(() => {
    if (open) reset({ prefix: 'T', from: 1, to: 10, seats: 4 });
  }, [open, reset]);
  const [prefix, from, to] = watch(['prefix', 'from', 'to']);
  const valid = Number.isInteger(from) && Number.isInteger(to) && to >= from;
  const errors = formState.errors;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add several tables"
      description="Numbered labels with the same prefix. Existing labels are skipped."
      size="sm"
      closeOnBackdrop={false}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="bulk-form" loading={busy}>
            {valid ? `Add ${to - from + 1} tables` : 'Add tables'}
          </Button>
        </>
      }
    >
      <form
        id="bulk-form"
        noValidate
        onSubmit={(e) => void handleSubmit(onSubmit)(e)}
        className="flex flex-col gap-4"
      >
        <Input
          label="Prefix"
          hint="Can be empty, or end with a space: “Table ” gives “Table 1”."
          maxLength={10}
          error={errors.prefix?.message}
          data-autofocus
          {...register('prefix')}
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="From"
            type="number"
            min={0}
            error={errors.from?.message}
            {...register('from', { valueAsNumber: true })}
          />
          <Input
            label="To"
            type="number"
            min={0}
            error={errors.to?.message}
            {...register('to', { valueAsNumber: true })}
          />
        </div>
        <Input
          label="Seats each"
          type="number"
          min={1}
          max={50}
          error={errors.seats?.message}
          {...register('seats', { valueAsNumber: true })}
        />
        {valid && (
          <p className="text-sm text-muted" aria-live="polite">
            Creates {prefix}
            {from}
            {to > from ? ` … ${prefix}${to}` : ''}
          </p>
        )}
      </form>
    </Modal>
  );
}
