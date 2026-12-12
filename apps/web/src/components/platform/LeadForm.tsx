'use client';

import { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  createLeadSchema,
  emailSchema,
  LeadStatus,
  type CreateLeadInput,
  type LeadAssigneeDto,
  type LeadDto,
  type UpdateLeadInput,
} from '@scanzaa/shared';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Textarea } from '@/components/ui/Textarea';
import { LEAD_STATUSES, leadStatusMeta } from './labels';

const shape = createLeadSchema.shape;

/** Form values are plain strings ('' = empty); the shared schemas' rules apply to each field (Rule 8). */
function makeSchema(requireAssignee: boolean) {
  return z
    .object({
      restaurantName: shape.restaurantName,
      contactName: shape.contactName,
      phone: shape.phone,
      email: emailSchema.or(z.literal('')),
      city: z.string().trim().max(80),
      status: z.enum(LeadStatus),
      notes: z.string().trim().max(2000, 'At most 2000 characters'),
      assignedToId: z.string(),
    })
    .refine((v) => !requireAssignee || v.assignedToId !== '', {
      path: ['assignedToId'],
      message: 'Choose a sales executive',
    });
}
type Values = z.infer<ReturnType<typeof makeSchema>>;

export const toCreateInput = (v: Values): CreateLeadInput => ({
  restaurantName: v.restaurantName,
  contactName: v.contactName,
  phone: v.phone,
  status: v.status,
  ...(v.email ? { email: v.email } : {}),
  ...(v.city.trim() ? { city: v.city.trim() } : {}),
  ...(v.notes.trim() ? { notes: v.notes.trim() } : {}),
  ...(v.assignedToId ? { assignedToId: v.assignedToId } : {}),
});

export const toUpdateInput = (v: Values, canAssign: boolean): UpdateLeadInput => ({
  restaurantName: v.restaurantName,
  contactName: v.contactName,
  phone: v.phone,
  status: v.status,
  email: v.email || null,
  city: v.city.trim() || null,
  notes: v.notes.trim() || null,
  ...(canAssign && v.assignedToId ? { assignedToId: v.assignedToId } : {}),
});

/**
 * Lead fields, shared by "New lead" (modal) and the lead drawer. Admins pick the sales executive; a sales
 * executive's leads are always their own.
 */
export function LeadForm({
  id,
  lead,
  canAssign,
  assignees,
  onSubmit,
}: {
  id: string;
  lead: LeadDto | null;
  canAssign: boolean;
  assignees: LeadAssigneeDto[];
  onSubmit: (values: Values) => Promise<void>;
}) {
  const schema = useMemo(() => makeSchema(canAssign && !lead), [canAssign, lead]);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<Values>({ resolver: zodResolver(schema) });

  useEffect(() => {
    reset({
      restaurantName: lead?.restaurantName ?? '',
      contactName: lead?.contactName ?? '',
      phone: lead?.phone ?? '',
      email: lead?.email ?? '',
      city: lead?.city ?? '',
      status: lead?.status ?? 'NEW',
      notes: lead?.notes ?? '',
      assignedToId: lead?.assignedTo.id ?? '',
    });
  }, [lead, reset]);

  return (
    <form id={id} onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
      <Input
        label="Restaurant name"
        required
        error={errors.restaurantName?.message}
        {...register('restaurantName')}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Contact person"
          required
          error={errors.contactName?.message}
          {...register('contactName')}
        />
        <Input
          label="Phone"
          type="tel"
          required
          error={errors.phone?.message}
          {...register('phone')}
        />
        <Input
          label="Email"
          type="email"
          hint="Optional"
          error={errors.email?.message}
          {...register('email')}
        />
        <Input label="City" hint="Optional" error={errors.city?.message} {...register('city')} />
      </div>
      <Select
        label="Stage"
        options={LEAD_STATUSES.map((s) => ({
          value: s,
          label: `${leadStatusMeta[s].label} — ${leadStatusMeta[s].hint}`,
        }))}
        error={errors.status?.message}
        {...register('status')}
      />
      {canAssign && (
        <Select
          label="Sales executive"
          required={!lead}
          placeholder={lead ? undefined : 'Choose…'}
          options={[
            ...(lead && !assignees.some((a) => a.id === lead.assignedTo.id)
              ? [{ value: lead.assignedTo.id, label: `${lead.assignedTo.name} (inactive)` }]
              : []),
            ...assignees.map((a) => ({ value: a.id, label: a.name })),
          ]}
          error={errors.assignedToId?.message}
          {...register('assignedToId')}
        />
      )}
      <Textarea
        label="Notes"
        rows={4}
        hint="Visible to admins and the assigned sales executive."
        error={errors.notes?.message}
        {...register('notes')}
      />
    </form>
  );
}
