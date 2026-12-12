/**
 * Landing-page contact details and links. PLACEHOLDERS until confirmed (PROGRESS.md → Open Questions):
 * edit here only. Empty values are hidden on the page (no dead links).
 */
export const site = {
  name: 'Scanzaa',
  tagline: 'Restaurant websites, QR table ordering and live kitchen screens, from one dashboard.',
  contactEmail: 'hello@scanzaa.in',
  /** E.164 digits without "+", e.g. "919876543210". Empty = hidden. */
  whatsapp: '',
  phone: '',
  socials: {
    instagram: '',
    facebook: '',
    linkedin: '',
    youtube: '',
  },
} as const;

/** "Get a demo" opens the visitor's mail app (no public demo-request endpoint yet). */
export function demoHref(plan?: string) {
  const subject = plan ? `Scanzaa demo request (${plan} plan)` : 'Scanzaa demo request';
  const body = 'Restaurant name:\nCity:\nPhone:\nBest time to call:\n';
  return `mailto:${site.contactEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
