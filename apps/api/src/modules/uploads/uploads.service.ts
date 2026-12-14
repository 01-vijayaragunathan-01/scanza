import {
  UPLOAD_MAX_DIMENSION,
  type UploadedDocumentDto,
  type UploadedImageDto,
} from '@scanzaa/shared';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Request } from 'express';
import { nanoid } from 'nanoid';
import sharp from 'sharp';
import { logActivity } from '../../lib/activity';
import { prisma } from '../../lib/prisma';
import { restaurantUploadDir, restaurantUploadUrl } from '../../lib/uploads';
import { AppError } from '../../utils/AppError';

const ALLOWED_FORMATS = new Set(['jpeg', 'png', 'webp']);
/** Refuse decompression bombs: ~40 megapixels is far above any phone photo we need. */
const MAX_INPUT_PIXELS = 40_000_000;

/** Decodes with sharp (the real check: the client's MIME type is only a hint) and re-encodes as WebP. */
async function toWebp(input: Buffer, maxDimension = UPLOAD_MAX_DIMENSION) {
  try {
    const image = sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'error' });
    const meta = await image.metadata();
    if (!meta.format || !ALLOWED_FORMATS.has(meta.format)) throw new Error('format');
    return await image
      .rotate()
      .resize({
        width: maxDimension,
        height: maxDimension,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: 80 })
      .toBuffer({ resolveWithObject: true });
  } catch {
    throw AppError.badRequest('This file is not a valid JPG, PNG or WebP image');
  }
}

/**
 * Re-encodes the upload (whatever the client claimed) as WebP, max 1200 px on the long side,
 * EXIF orientation applied and metadata stripped, then saves it to UPLOAD_DIR/{restaurantId}/{nanoid}.webp.
 */
export async function saveImage(
  req: Request,
  restaurantId: string,
  file: Express.Multer.File | undefined,
): Promise<UploadedImageDto> {
  if (!file) throw AppError.badRequest('Attach a JPG, PNG or WebP image in the "file" field');

  const exists = await prisma.restaurant.count({ where: { id: restaurantId, deletedAt: null } });
  if (!exists) throw AppError.notFound('Restaurant not found');

  const out = await toWebp(file.buffer);

  const fileName = `${nanoid(16)}.webp`;
  const dir = restaurantUploadDir(restaurantId);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, fileName), out.data);

  const url = restaurantUploadUrl(restaurantId, fileName);
  await logActivity(req, {
    action: 'upload.image',
    entityType: 'Upload',
    entityId: fileName,
    restaurantId,
    meta: { url, bytes: out.info.size, originalType: file.mimetype },
  });
  return { url, width: out.info.width, height: out.info.height, bytes: out.info.size };
}

/** Certificates stay readable: up to 2400 px (dish photos: 1200). */
const DOCUMENT_MAX_DIMENSION = 2400;
const isPdf = (b: Buffer) => b.subarray(0, 5).toString('latin1') === '%PDF-';

/**
 * GSTIN / FSSAI certificates (Prompt 23): a PDF is kept as-is after checking its real header (the client's MIME
 * type is only a hint); an image is re-encoded as WebP like other uploads. Saved under the restaurant's folder
 * with an unguessable name.
 */
export async function saveDocument(
  req: Request,
  restaurantId: string,
  file: Express.Multer.File | undefined,
): Promise<UploadedDocumentDto> {
  if (!file) throw AppError.badRequest('Attach a PDF or an image in the "file" field');
  const exists = await prisma.restaurant.count({ where: { id: restaurantId, deletedAt: null } });
  if (!exists) throw AppError.notFound('Restaurant not found');

  let data: Buffer;
  let kind: UploadedDocumentDto['kind'];
  if (isPdf(file.buffer)) {
    data = file.buffer;
    kind = 'pdf';
  } else if (file.mimetype === 'application/pdf') {
    throw AppError.badRequest('This file is not a valid PDF');
  } else {
    data = (await toWebp(file.buffer, DOCUMENT_MAX_DIMENSION)).data;
    kind = 'image';
  }
  const fileName = `${nanoid(16)}.${kind === 'pdf' ? 'pdf' : 'webp'}`;
  const dir = restaurantUploadDir(restaurantId);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, fileName), data);

  const url = restaurantUploadUrl(restaurantId, fileName);
  await logActivity(req, {
    action: 'upload.document',
    entityType: 'Upload',
    entityId: fileName,
    restaurantId,
    meta: { url, bytes: data.length, kind },
  });
  return { url, kind, bytes: data.length };
}
