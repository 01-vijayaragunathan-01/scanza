import type {
  KioskOrderInput,
  KioskOrderResultDto,
  KioskSessionDto,
  PublicMenuDto,
} from '@scanzaa/shared';
import { ApiError, apiGet, apiPost } from '@/lib/api';

/**
 * The kiosk's calls (SCANZAA.md Prompt 26). The paired device's httpOnly cookie is its credential, so a 401 here
 * means "pair again", never "go to the sign-in page".
 */
const cfg = { skipAuthRedirect: true } as const;
const base = (slug: string) => `/public/kiosk/${encodeURIComponent(slug)}`;

export const kioskSession = (slug: string) => apiGet<KioskSessionDto>(`${base(slug)}/session`, cfg);
export const kioskPair = (slug: string, code: string) =>
  apiPost<KioskSessionDto>(`${base(slug)}/pair`, { code }, cfg);
export const kioskOrder = (slug: string, body: KioskOrderInput) =>
  apiPost<KioskOrderResultDto>(`${base(slug)}/orders`, body, cfg);
export const kioskForget = (slug: string) => apiPost<{ ok: true }>(`${base(slug)}/forget`, {}, cfg);
export const kioskMenu = (slug: string) =>
  apiGet<PublicMenuDto>(`/public/restaurants/${encodeURIComponent(slug)}/menu`, cfg);

export const isNotPaired = (e: unknown) =>
  e instanceof ApiError && (e.code === 'KIOSK_NOT_PAIRED' || e.status === 401);
