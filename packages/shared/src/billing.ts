import { z } from 'zod';
import { phoneSchema } from './schemas/common';

/**
 * Billing settings & compliance (SCANZAA.md Prompt 23): what is printed on every bill, and the GSTIN / FSSAI checks.
 * The checks catch typos and made-up numbers; they cannot prove a number belongs to the restaurant — that is what
 * the platform admins' verification (public FoSCoS / GST lookups) is for.
 */

export const PaperWidth = { MM_80: 'MM_80', MM_58: 'MM_58' } as const;
export type PaperWidth = (typeof PaperWidth)[keyof typeof PaperWidth];

export const ComplianceStatus = {
  UNVERIFIED: 'UNVERIFIED',
  VERIFIED: 'VERIFIED',
  REJECTED: 'REJECTED',
} as const;
export type ComplianceStatus = (typeof ComplianceStatus)[keyof typeof ComplianceStatus];

/** States and union territories with their GST state codes (the first two characters of a GSTIN). */
export const INDIAN_STATES: readonly { code: string; name: string }[] = [
  { code: '35', name: 'Andaman and Nicobar Islands' },
  { code: '37', name: 'Andhra Pradesh' },
  { code: '12', name: 'Arunachal Pradesh' },
  { code: '18', name: 'Assam' },
  { code: '10', name: 'Bihar' },
  { code: '04', name: 'Chandigarh' },
  { code: '22', name: 'Chhattisgarh' },
  { code: '26', name: 'Dadra and Nagar Haveli and Daman and Diu' },
  { code: '07', name: 'Delhi' },
  { code: '30', name: 'Goa' },
  { code: '24', name: 'Gujarat' },
  { code: '06', name: 'Haryana' },
  { code: '02', name: 'Himachal Pradesh' },
  { code: '01', name: 'Jammu and Kashmir' },
  { code: '20', name: 'Jharkhand' },
  { code: '29', name: 'Karnataka' },
  { code: '32', name: 'Kerala' },
  { code: '38', name: 'Ladakh' },
  { code: '31', name: 'Lakshadweep' },
  { code: '23', name: 'Madhya Pradesh' },
  { code: '27', name: 'Maharashtra' },
  { code: '14', name: 'Manipur' },
  { code: '17', name: 'Meghalaya' },
  { code: '15', name: 'Mizoram' },
  { code: '13', name: 'Nagaland' },
  { code: '21', name: 'Odisha' },
  { code: '34', name: 'Puducherry' },
  { code: '03', name: 'Punjab' },
  { code: '08', name: 'Rajasthan' },
  { code: '11', name: 'Sikkim' },
  { code: '33', name: 'Tamil Nadu' },
  { code: '36', name: 'Telangana' },
  { code: '16', name: 'Tripura' },
  { code: '09', name: 'Uttar Pradesh' },
  { code: '05', name: 'Uttarakhand' },
  { code: '19', name: 'West Bengal' },
];
const STATE_CODES = new Set(INDIAN_STATES.map((s) => s.code));
/** Codes still found on older registrations (Daman & Diu before the 2020 merger, Andhra Pradesh before 2014). */
const LEGACY_GST_STATE_CODES = new Set(['25', '28', '97']);
export const stateName = (code: string | null | undefined) =>
  INDIAN_STATES.find((s) => s.code === code)?.name ?? null;

const GST_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

/** The GSTIN's 15th character, from the first 14 (the GST network's published mod-36 check). */
export function gstinCheckChar(first14: string): string {
  let total = 0;
  for (let i = 0; i < 14; i++) {
    const v = GST_CHARS.indexOf(first14[i]!) * (i % 2 === 0 ? 1 : 2);
    total += Math.floor(v / 36) + (v % 36);
  }
  return GST_CHARS[(36 - (total % 36)) % 36]!;
}

export const normalizeGstin = (v: string) => v.replace(/\s+/g, '').toUpperCase();

/** null when fine, otherwise why not (for forms and the API). */
export function gstinProblem(raw: string, stateCode?: string | null): string | null {
  const g = normalizeGstin(raw);
  if (g.length !== 15) return 'A GSTIN has 15 characters';
  if (!GSTIN_PATTERN.test(g)) return 'This doesn’t look like a GSTIN (e.g. 32ABCDE1234F1Z5)';
  const state = g.slice(0, 2);
  if (!STATE_CODES.has(state) && !LEGACY_GST_STATE_CODES.has(state))
    return 'The first two digits are not an Indian state code';
  if (gstinCheckChar(g.slice(0, 14)) !== g[14])
    return 'This GSTIN has a typo: its last character doesn’t match the rest';
  if (stateCode && state !== stateCode) {
    return `This GSTIN is registered in ${stateName(state) ?? `state ${state}`}, not ${
      stateName(stateCode) ?? `state ${stateCode}`
    }`;
  }
  return null;
}

export const normalizeFssai = (v: string) => v.replace(/[\s-]+/g, '');

/**
 * FSSAI licence / registration numbers: 14 digits; the first is 1 (licence) or 2 (registration), the next two a
 * state code (00 on central licences). Rejects obvious fillers such as 11111111111111.
 */
export function fssaiProblem(raw: string): string | null {
  const f = normalizeFssai(raw);
  if (!/^\d{14}$/.test(f)) return 'An FSSAI number has exactly 14 digits';
  if (f[0] !== '1' && f[0] !== '2')
    return 'FSSAI numbers start with 1 (licence) or 2 (registration)';
  const state = Number(f.slice(1, 3));
  if (state > 38) return 'Digits 2–3 should be a state code (00–38)';
  if (/^(\d)\1+$/.test(f)) return 'This doesn’t look like a real FSSAI number';
  return null;
}

// ---------- schemas ----------

const optionalText = (max: number) => z.string().trim().max(max).nullable();
const gstinField = z
  .string()
  .transform(normalizeGstin)
  .superRefine((v, ctx) => {
    const p = gstinProblem(v);
    if (p) ctx.addIssue({ code: 'custom', message: p });
  })
  .nullable();
const fssaiField = z
  .string()
  .transform(normalizeFssai)
  .superRefine((v, ctx) => {
    const p = fssaiProblem(v);
    if (p) ctx.addIssue({ code: 'custom', message: p });
  })
  .nullable();

/** PATCH /restaurants/:rid/billing — any subset; null clears a field. */
export const updateBillingSettingsSchema = z
  .object({
    legalName: optionalText(120),
    billAddress: optionalText(300),
    billPhone: phoneSchema.nullable(),
    stateCode: z
      .string()
      .refine((c) => STATE_CODES.has(c), 'Pick a state from the list')
      .nullable(),
    gstin: gstinField,
    fssaiNumber: fssaiField,
    fssaiExpiresOn: z.iso.date().nullable(),
    pricesIncludeTax: z.boolean(),
    billPrefix: z
      .string()
      .trim()
      .max(8)
      .regex(/^[A-Za-z0-9]*$/, 'Letters and digits only')
      .transform((v) => v.toUpperCase())
      .nullable(),
    billFooter: optionalText(200),
    paperWidth: z.enum(PaperWidth),
    gstCertUrl: z.string().trim().max(500).nullable(),
    fssaiCertUrl: z.string().trim().max(500).nullable(),
    /** Required (true) when GSTIN or FSSAI changes: "these numbers belong to my business and are valid". */
    declaration: z.literal(true).optional(),
  })
  .partial()
  .refine((v) => Object.keys(v).some((k) => k !== 'declaration'), { message: 'Nothing to update' });
export type UpdateBillingSettingsInput = z.infer<typeof updateBillingSettingsSchema>;

/** POST /restaurants/:rid/billing/verify (platform admins). */
export const verifyComplianceSchema = z.object({
  status: z.enum([ComplianceStatus.VERIFIED, ComplianceStatus.REJECTED]),
  note: z.string().trim().max(500).optional(),
});
export type VerifyComplianceInput = z.infer<typeof verifyComplianceSchema>;

// ---------- DTOs ----------

export type RestaurantBillingDto = {
  restaurantId: string;
  legalName: string | null;
  billAddress: string | null;
  billPhone: string | null;
  stateCode: string | null;
  gstin: string | null;
  fssaiNumber: string | null;
  /** YYYY-MM-DD */
  fssaiExpiresOn: string | null;
  pricesIncludeTax: boolean;
  billPrefix: string | null;
  billFooter: string | null;
  paperWidth: PaperWidth;
  complianceStatus: ComplianceStatus;
  complianceNote: string | null;
  verifiedAt: string | null;
  verifiedBy: { id: string; name: string } | null;
  gstCertUrl: string | null;
  fssaiCertUrl: string | null;
  /** From the restaurant: GST % (0 = not GST-registered), name, address, phone, logo — bill fallbacks. */
  restaurant: {
    name: string;
    address: string | null;
    phone: string | null;
    logoUrl: string | null;
    taxPercent: number;
  };
  updatedAt: string | null;
};

/** Short compliance state for platform lists. */
export type ComplianceSummary = {
  status: ComplianceStatus;
  hasGstin: boolean;
  hasFssai: boolean;
};

/** Days until the FSSAI licence expires (negative = expired); null when no date is set. */
export function fssaiDaysLeft(expiresOn: string | null, today = new Date()): number | null {
  if (!expiresOn) return null;
  const end = Date.parse(`${expiresOn}T23:59:59+05:30`);
  return Math.ceil((end - today.getTime()) / 86_400_000);
}

// ---------- documents (certificates) ----------

export const UPLOAD_DOCUMENT_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;
export type UploadedDocumentDto = { url: string; kind: 'pdf' | 'image'; bytes: number };
