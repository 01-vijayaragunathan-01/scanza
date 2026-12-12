import type { UploadedImageDto } from '@scanzaa/shared';
import { apiPost } from './api';

/**
 * POST /uploads/image for one restaurant (multipart field `file`). The API converts to WebP (max 1200 px) and
 * returns its public URL. Validate type/size first (ImagePicker does) so users get a friendly message.
 */
export async function uploadImage(restaurantId: string, file: File): Promise<string> {
  const body = new FormData();
  body.append('file', file);
  const res = await apiPost<UploadedImageDto>('/uploads/image', body, {
    params: { restaurantId },
    timeout: 60_000,
  });
  return res.url;
}
