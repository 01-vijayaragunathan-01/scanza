import { env } from '../config/env';

/** Public site URL for a restaurant, e.g. https://demo.scanzaa.in (prod) or http://demo.localhost:3000 (dev). */
export function tenantSiteUrl(slug: string): string {
  return env.TENANT_URL_TEMPLATE.replace('{slug}', slug);
}
