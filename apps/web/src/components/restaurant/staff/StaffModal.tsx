'use client';

import { useEffect } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  RestaurantRole,
  emailSchema,
  nameSchema,
  phoneSchema,
  type StaffMemberDto,
} from '@scanzaa/shared';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';

export const STAFF_ROLE_LABEL: Record<RestaurantRole, string> = {
  OWNER: 'Owner',
  MANAGER: 'Manager',
  WAITER: 'Waiter',
  CHEF: 'Chef',
  CASHIER: 'Cashier',
};
export const STAFF_ROLE_HINT: Record<RestaurantRole, string> = {
  OWNER: 'Everything, including settings and managers',
  MANAGER: 'Menu, tables, orders, bills and waiters / chefs / cashiers',
  WAITER: 'Takes orders and serves tables',
  CHEF: 'Kitchen screen and sold-out dishes',
  CASHIER: 'Live orders and bills: print and settle',
};

const schema = z.object({
  name: nameSchema,
  email: z.union([emailSchema, z.literal('')]),
  phone: z.union([phoneSchema, z.literal('')]),
  role: z.enum(RestaurantRole),
});
export type StaffFormValues = z.infer<typeof schema>;

/**
 * Add a staff member (name, email, phone, role) or edit one. The email is their sign-in: only the Owner and the
 * Scanzaa team may change it (`canEditEmail`).
 */
export function StaffModal({
  open,
  member,
  roles,
  busy,
  onClose,
  onSubmit,
  canEditEmail = false,
}: {
  open: boolean;
  /** null = new member */
  member: StaffMemberDto | null;
  /** Roles this person may give (assignableRestaurantRoles). */
  roles: RestaurantRole[];
  busy: boolean;
  onClose: () => void;
  onSubmit: (values: StaffFormValues) => void;
  canEditEmail?: boolean;
}) {
  const fallbackRole = roles.includes('WAITER') ? 'WAITER' : (roles[0] ?? 'WAITER');
  const { register, handleSubmit, reset, setError, formState } = useForm<StaffFormValues>({
    resolver: zodResolver(schema) as Resolver<StaffFormValues>,
  });
  useEffect(() => {
    if (!open) return;
    reset(
      member
        ? { name: member.name, email: member.email, phone: member.phone ?? '', role: member.role }
        : { name: '', email: '', phone: '', role: fallbackRole },
    );
  }, [open, member, reset, fallbackRole]);
  const errors = formState.errors;
  const roleOptions = (
    member && !roles.includes(member.role) ? [member.role, ...roles] : roles
  ).map((r) => ({ value: r, label: `${STAFF_ROLE_LABEL[r]} — ${STAFF_ROLE_HINT[r]}` }));

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={member ? `Edit ${member.name}` : 'Add a staff member'}
      description={
        member
          ? canEditEmail
            ? 'Their email is how they sign in: if you change it, they sign in with the new one.'
            : 'Their email is how they sign in; only the owner can change it.'
          : 'They get a temporary password and choose their own at first sign-in.'
      }
      closeOnBackdrop={false}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="staff-form" loading={busy}>
            {member ? 'Save' : 'Add member'}
          </Button>
        </>
      }
    >
      <form
        id="staff-form"
        noValidate
        onSubmit={(e) =>
          void handleSubmit((v) => {
            if ((!member || canEditEmail) && !v.email) {
              setError('email', { message: 'Enter their email address' });
              return;
            }
            onSubmit(v);
          })(e)
        }
        className="flex flex-col gap-4"
      >
        <Input
          label="Name"
          required
          autoComplete="off"
          error={errors.name?.message}
          data-autofocus
          {...register('name')}
        />
        <Input
          label="Email"
          type="email"
          required={!member || canEditEmail}
          readOnly={!!member && !canEditEmail}
          autoComplete="off"
          hint={
            member
              ? undefined
              : 'If they already have a Scanzaa account, it is added to this restaurant.'
          }
          error={errors.email?.message}
          {...register('email')}
        />
        <Input
          label="Phone"
          type="tel"
          autoComplete="off"
          hint="Optional"
          error={errors.phone?.message}
          {...register('phone')}
        />
        <Select
          label="Role"
          required
          options={roleOptions}
          disabled={!!member && !roles.includes(member.role)}
          error={errors.role?.message}
          {...register('role')}
        />
      </form>
    </Modal>
  );
}
