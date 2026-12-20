import {
  gstinProblem,
  type RestaurantBillingDto,
  type UpdateBillingSettingsInput,
  type VerifyComplianceInput,
} from '@scanzaa/shared';
import type { Prisma } from '@prisma/client';
import type { Request } from 'express';
import { diffOf, logActivity } from '../../lib/activity';
import { prisma } from '../../lib/prisma';
import { isRestaurantDocumentUrl } from '../../lib/uploads';
import { AppError } from '../../utils/AppError';

const billingSelect = {
  legalName: true,
  billAddress: true,
  billPhone: true,
  stateCode: true,
  gstin: true,
  fssaiNumber: true,
  fssaiExpiresOn: true,
  pricesIncludeTax: true,
  billPrefix: true,
  billFooter: true,
  paperWidth: true,
  complianceStatus: true,
  complianceNote: true,
  verifiedAt: true,
  verifiedBy: { select: { id: true, name: true } },
  gstCertUrl: true,
  fssaiCertUrl: true,
  updatedAt: true,
} satisfies Prisma.RestaurantBillingSelect;

type BillingRow = Prisma.RestaurantBillingGetPayload<{ select: typeof billingSelect }>;

async function loadRestaurant(rid: string) {
  const r = await prisma.restaurant.findFirst({
    where: { id: rid, deletedAt: null },
    select: {
      id: true,
      name: true,
      address: true,
      phone: true,
      logoUrl: true,
      taxPercent: true,
      billing: { select: billingSelect },
    },
  });
  if (!r) throw AppError.notFound('Restaurant not found');
  return r;
}

const ymd = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

function toDto(r: Awaited<ReturnType<typeof loadRestaurant>>): RestaurantBillingDto {
  const b: BillingRow | null = r.billing;
  return {
    restaurantId: r.id,
    legalName: b?.legalName ?? null,
    billAddress: b?.billAddress ?? null,
    billPhone: b?.billPhone ?? null,
    stateCode: b?.stateCode ?? null,
    gstin: b?.gstin ?? null,
    fssaiNumber: b?.fssaiNumber ?? null,
    fssaiExpiresOn: ymd(b?.fssaiExpiresOn ?? null),
    pricesIncludeTax: b?.pricesIncludeTax ?? false,
    billPrefix: b?.billPrefix ?? null,
    billFooter: b?.billFooter ?? null,
    paperWidth: b?.paperWidth ?? 'MM_80',
    complianceStatus: b?.complianceStatus ?? 'UNVERIFIED',
    complianceNote: b?.complianceNote ?? null,
    verifiedAt: b?.verifiedAt?.toISOString() ?? null,
    verifiedBy: b?.verifiedBy ?? null,
    gstCertUrl: b?.gstCertUrl ?? null,
    fssaiCertUrl: b?.fssaiCertUrl ?? null,
    restaurant: {
      name: r.name,
      address: r.address,
      phone: r.phone,
      logoUrl: r.logoUrl,
      taxPercent: r.taxPercent,
    },
    updatedAt: b?.updatedAt.toISOString() ?? null,
  };
}

/** GET /restaurants/:rid/billing — defaults when never saved. */
export async function getBillingSettings(rid: string): Promise<RestaurantBillingDto> {
  return toDto(await loadRestaurant(rid));
}

const NUMBER_FIELDS = ['gstin', 'fssaiNumber'] as const;

/**
 * PATCH /restaurants/:rid/billing (Owner, platform admins). Changing the GSTIN or FSSAI number needs the owner's
 * declaration and puts the restaurant back to UNVERIFIED for the Scanzaa team to check again.
 */
export async function updateBillingSettings(
  req: Request,
  rid: string,
  input: UpdateBillingSettingsInput,
): Promise<RestaurantBillingDto> {
  const r = await loadRestaurant(rid);
  const before = toDto(r);
  const { declaration, ...settings } = input;
  const { fssaiExpiresOn, ...fields } = settings;

  const numbersChanged = NUMBER_FIELDS.filter(
    (k) => fields[k] !== undefined && (fields[k] ?? null) !== before[k],
  );
  if (numbersChanged.some((k) => fields[k] !== null) && declaration !== true) {
    throw new AppError(
      400,
      'DECLARATION_REQUIRED',
      'Confirm that these numbers belong to your business and are valid',
    );
  }

  // The GSTIN must be from the restaurant's state (both may arrive in this request or already be saved).
  const gstin = fields.gstin !== undefined ? fields.gstin : before.gstin;
  const stateCode = fields.stateCode !== undefined ? fields.stateCode : before.stateCode;
  if (gstin) {
    const problem = gstinProblem(gstin, stateCode);
    if (problem) throw AppError.badRequest(problem);
  }

  for (const k of ['gstCertUrl', 'fssaiCertUrl'] as const) {
    const url = fields[k];
    if (url && !isRestaurantDocumentUrl(rid, url)) {
      throw AppError.badRequest('Upload the certificate with Scanzaa first');
    }
  }

  const data: Prisma.RestaurantBillingUncheckedUpdateInput = {
    ...fields,
    ...(fssaiExpiresOn !== undefined
      ? { fssaiExpiresOn: fssaiExpiresOn ? new Date(`${fssaiExpiresOn}T00:00:00Z`) : null }
      : {}),
    ...(numbersChanged.length > 0
      ? {
          complianceStatus: 'UNVERIFIED',
          complianceNote: null,
          verifiedAt: null,
          verifiedById: null,
        }
      : {}),
  };

  const changed = Object.keys(input).filter(
    (k) =>
      k !== 'declaration' &&
      (input as Record<string, unknown>)[k] !== (before as unknown as Record<string, unknown>)[k],
  );

  await prisma.$transaction(async (tx) => {
    await tx.restaurantBilling.upsert({
      where: { restaurantId: rid },
      create: { ...(data as Prisma.RestaurantBillingUncheckedCreateInput), restaurantId: rid },
      update: data,
    });
    await logActivity(
      req,
      {
        action: 'billing.update',
        entityType: 'RestaurantBilling',
        entityId: rid,
        restaurantId: rid,
        meta: {
          changed,
          diff: diffOf(before, settings),
          // Old → new for the identifiers that matter for compliance.
          ...Object.fromEntries(
            numbersChanged.map((k) => [k, { from: before[k], to: fields[k] ?? null }]),
          ),
          ...(numbersChanged.length > 0 ? { complianceReset: true } : {}),
        },
      },
      tx,
    );
  });
  return getBillingSettings(rid);
}

/** POST /restaurants/:rid/billing/verify — the Scanzaa team marks the numbers verified or rejected. */
export async function verifyCompliance(
  req: Request,
  rid: string,
  input: VerifyComplianceInput,
): Promise<RestaurantBillingDto> {
  const r = await loadRestaurant(rid);
  if (!r.billing || (!r.billing.gstin && !r.billing.fssaiNumber)) {
    throw AppError.conflict('There is no GSTIN or FSSAI number to verify yet');
  }
  await prisma.$transaction(async (tx) => {
    await tx.restaurantBilling.update({
      where: { restaurantId: rid },
      data: {
        complianceStatus: input.status,
        complianceNote: input.note ?? null,
        verifiedAt: new Date(),
        verifiedById: req.auth!.userId,
      },
    });
    await logActivity(
      req,
      {
        action: input.status === 'VERIFIED' ? 'billing.verify' : 'billing.reject',
        entityType: 'RestaurantBilling',
        entityId: rid,
        restaurantId: rid,
        meta: {
          gstin: r.billing!.gstin,
          fssaiNumber: r.billing!.fssaiNumber,
          note: input.note ?? null,
        },
      },
      tx,
    );
  });
  return getBillingSettings(rid);
}
