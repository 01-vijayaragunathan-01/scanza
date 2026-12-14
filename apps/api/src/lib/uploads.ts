import path from 'node:path';
import { env } from '../config/env';

/** Absolute upload root (UPLOAD_DIR). */
export const uploadRoot = () => path.resolve(env.UPLOAD_DIR);

/** Folder of one restaurant's images; refuses anything that would escape the upload root. */
export function restaurantUploadDir(restaurantId: string): string {
  const root = uploadRoot();
  const dir = path.resolve(root, restaurantId);
  if (path.dirname(dir) !== root) throw new Error('Invalid upload folder');
  return dir;
}

export const restaurantUploadUrl = (restaurantId: string, fileName: string) =>
  `${env.UPLOAD_PUBLIC_URL}/${restaurantId}/${fileName}`;

/** True when `url` is a certificate uploaded for this restaurant (POST /uploads/document): WebP or PDF. */
export function isRestaurantDocumentUrl(restaurantId: string, url: string): boolean {
  const prefix = `${env.UPLOAD_PUBLIC_URL}/${restaurantId}/`;
  return (
    url.startsWith(prefix) && /^[A-Za-z0-9_-]{8,64}\.(webp|pdf)$/.test(url.slice(prefix.length))
  );
}

/** True when `url` is an image uploaded for this restaurant (POST /uploads/image). */
export function isRestaurantUploadUrl(restaurantId: string, url: string): boolean {
  const prefix = `${env.UPLOAD_PUBLIC_URL}/${restaurantId}/`;
  return url.startsWith(prefix) && /^[A-Za-z0-9_-]{8,64}\.webp$/.test(url.slice(prefix.length));
}
