'use client';

import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  createPlatformUserSchema,
  MANAGEABLE_PLATFORM_ROLES,
  nameSchema,
  phoneSchema,
  type PlatformUserDto,
} from '@scanzaa/shared';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
import { PLATFORM_ROLE_LABEL } from '@/lib/session';

const roleOptions = MANAGEABLE_PLATFORM_ROLES.map((r) => ({
  value: r,
  label: PLATFORM_ROLE_LABEL[r],
}));
const optionalPhone = phoneSchema.or(z.literal(''));

// Shared API schemas (Rule 8), with an empty phone box allowed in the form.
const createForm = createPlatformUserSchema.extend({ phone: optionalPhone });
const editForm = z.object({
  name: nameSchema,
  phone: optionalPhone,
  platformRole: z.enum(MANAGEABLE_PLATFORM_ROLES).optional(),
});
type CreateValues = z.infer<typeof createForm>;
type EditValues = z.infer<typeof editForm>;

export type TeamMemberSubmit =
  | {
      mode: 'create';
      values: {
        name: string;
        email: string;
        phone?: string;
        platformRole: CreateValues['platformRole'];
      };
    }
  | {
      mode: 'edit';
      values: { name: string; phone: string | null; platformRole?: EditValues['platformRole'] };
    };

/** Add or edit a platform team member. Role can't be changed for Super Admins or yourself. */
export function TeamMemberModal({
  open,
  onClose,
  member,
  isSelf,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  /** null = create. */
  member: PlatformUserDto | null;
  isSelf: boolean;
  onSubmit: (data: TeamMemberSubmit) => Promise<void>;
}) {
  return member ? (
    <EditForm open={open} onClose={onClose} member={member} isSelf={isSelf} onSubmit={onSubmit} />
  ) : (
    <CreateForm open={open} onClose={onClose} onSubmit={onSubmit} />
  );
}

function CreateForm({
  open,
  onClose,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (data: TeamMemberSubmit) => Promise<void>;
}) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateValues>({
    resolver: zodResolver(createForm),
    defaultValues: { name: '', email: '', phone: '', platformRole: 'SALES_EXECUTIVE' },
  });
  useEffect(() => {
    if (open) reset();
  }, [open, reset]);

  const submit = handleSubmit(async ({ phone, ...rest }) => {
    await onSubmit({ mode: 'create', values: { ...rest, phone: phone || undefined } });
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add team member"
      description="They get a temporary password and choose their own when they first log in."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="team-member-form" loading={isSubmitting}>
            Add member
          </Button>
        </>
      }
    >
      <form id="team-member-form" onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Input
          label="Name"
          required
          autoComplete="off"
          error={errors.name?.message}
          {...register('name')}
        />
        <Input
          label="Email"
          type="email"
          required
          autoComplete="off"
          error={errors.email?.message}
          {...register('email')}
        />
        <Input
          label="Phone"
          type="tel"
          hint="Optional"
          autoComplete="off"
          error={errors.phone?.message}
          {...register('phone')}
        />
        <Select
          label="Role"
          required
          options={roleOptions}
          error={errors.platformRole?.message}
          hint="Admins manage restaurants; sales executives manage their own leads."
          {...register('platformRole')}
        />
      </form>
    </Modal>
  );
}

function EditForm({
  open,
  onClose,
  member,
  isSelf,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  member: PlatformUserDto;
  isSelf: boolean;
  onSubmit: (data: TeamMemberSubmit) => Promise<void>;
}) {
  const roleLocked = isSelf || member.platformRole === 'SUPER_ADMIN';
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<EditValues>({ resolver: zodResolver(editForm) });

  useEffect(() => {
    if (open) {
      reset({
        name: member.name,
        phone: member.phone ?? '',
        platformRole: member.platformRole === 'SUPER_ADMIN' ? undefined : member.platformRole,
      });
    }
  }, [open, member, reset]);

  const submit = handleSubmit(async ({ name, phone, platformRole }) => {
    await onSubmit({
      mode: 'edit',
      values: {
        name,
        phone: phone || null,
        ...(!roleLocked && platformRole !== member.platformRole ? { platformRole } : {}),
      },
    });
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Edit ${member.name}`}
      description={member.email}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="team-member-form" loading={isSubmitting}>
            Save changes
          </Button>
        </>
      }
    >
      <form id="team-member-form" onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Input
          label="Name"
          required
          autoComplete="off"
          error={errors.name?.message}
          {...register('name')}
        />
        <Input
          label="Phone"
          type="tel"
          hint="Optional"
          autoComplete="off"
          error={errors.phone?.message}
          {...register('phone')}
        />
        {roleLocked ? (
          <p className="text-sm text-muted">
            Role:{' '}
            <span className="font-medium text-ink">{PLATFORM_ROLE_LABEL[member.platformRole]}</span>
            {isSelf
              ? ' (you can’t change your own role)'
              : ' (Super Admin roles are set up by Scanzaa)'}
          </p>
        ) : (
          <Select
            label="Role"
            options={roleOptions}
            error={errors.platformRole?.message}
            {...register('platformRole')}
          />
        )}
      </form>
    </Modal>
  );
}
