import type { MetadataRoute } from 'next';
import { publicEnv } from '@/lib/env';

/** Marketing pages only. Restaurant sites live on their own subdomains. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${publicEnv.siteUrl}/`, changeFrequency: 'monthly', priority: 1 }];
}
