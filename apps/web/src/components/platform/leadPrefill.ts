import type { LeadConversionPrefill } from '@scanzaa/shared';

/**
 * Hand-off from "Convert to website" (leads board) to the Add Website wizard (Prompt 16): the board stores the
 * prefill from POST /leads/:id/convert and opens /dashboard/restaurants/new?lead={id}. The wizard reads it with
 * takeLeadPrefill(id); if it is missing (page reloaded, new tab) it calls the convert endpoint itself.
 */
const keyFor = (leadId: string) => `scanzaa:lead-prefill:${leadId}`;

export function saveLeadPrefill(prefill: LeadConversionPrefill): void {
  try {
    sessionStorage.setItem(keyFor(prefill.leadId), JSON.stringify(prefill));
  } catch {
    // Storage full or blocked: the wizard falls back to the API.
  }
}

export function takeLeadPrefill(leadId: string): LeadConversionPrefill | null {
  try {
    const raw = sessionStorage.getItem(keyFor(leadId));
    if (!raw) return null;
    sessionStorage.removeItem(keyFor(leadId));
    return JSON.parse(raw) as LeadConversionPrefill;
  } catch {
    return null;
  }
}
