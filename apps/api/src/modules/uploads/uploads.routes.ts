import {
  Permission,
  UPLOAD_DOCUMENT_TYPES,
  UPLOAD_IMAGE_TYPES,
  UPLOAD_MAX_BYTES,
} from '@scanzaa/shared';
import { Router, type RequestHandler } from 'express';
import multer from 'multer';
import { authenticate } from '../../middlewares/authenticate';
import { requirePermission, requireRestaurantRole } from '../../middlewares/guards';
import { createRateLimiter } from '../../middlewares/rateLimit';
import { validate } from '../../middlewares/validate';
import { AppError } from '../../utils/AppError';
import { asyncHandler } from '../../utils/asyncHandler';
import * as ctrl from './uploads.controller';
import { uploadImageQuerySchema, type UploadImageQuery } from './uploads.schema';

const ALLOWED_TYPES: readonly string[] = UPLOAD_IMAGE_TYPES;

const multerSingle = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: UPLOAD_MAX_BYTES, files: 1, fields: 5, parts: 6 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_TYPES.includes(file.mimetype)) cb(null, true);
    else cb(AppError.badRequest('Only JPG, PNG or WebP images are allowed'));
  },
}).single('file');

/** Runs multer and turns its errors into AppErrors (413 for too large). */
const parseImage: RequestHandler = (req, res, next) => {
  multerSingle(req, res, (err: unknown) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(new AppError(413, 'PAYLOAD_TOO_LARGE', 'Images must be 2 MB or smaller'));
      }
      return next(AppError.badRequest(`Upload error: ${err.message}`));
    }
    next(err);
  });
};

/** The restaurant guard reads :rid; this route takes it from ?restaurantId=. */
const ridFromQuery: RequestHandler = (req, _res, next) => {
  req.params.rid = (req.query as unknown as UploadImageQuery).restaurantId;
  next();
};

/** 30 uploads per minute per IP. */
const uploadRateLimit = createRateLimiter({ windowMs: 60_000, limit: 30 });

/**
 * POST /uploads/image?restaurantId=… (multipart, field "file").
 * Guards run before the body is read, so strangers can't make the API buffer 2 MB.
 * Who: anyone who can manage the menu (OWNER, MANAGER, admins) — covers dish photos, logo and hero image.
 */
export const uploadsRoutes: Router = Router();
uploadsRoutes.post(
  '/image',
  authenticate,
  validate({ query: uploadImageQuerySchema }),
  ridFromQuery,
  requireRestaurantRole(),
  requirePermission(Permission.MENU_MANAGE),
  uploadRateLimit,
  parseImage,
  asyncHandler(ctrl.uploadImage),
);

const DOCUMENT_TYPES: readonly string[] = UPLOAD_DOCUMENT_TYPES;
const multerDocument = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: UPLOAD_MAX_BYTES, files: 1, fields: 5, parts: 6 },
  fileFilter: (_req, file, cb) => {
    if (DOCUMENT_TYPES.includes(file.mimetype)) cb(null, true);
    else cb(AppError.badRequest('Only PDF, JPG, PNG or WebP files are allowed'));
  },
}).single('file');
const parseDocument: RequestHandler = (req, res, next) => {
  multerDocument(req, res, (err: unknown) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(new AppError(413, 'PAYLOAD_TOO_LARGE', 'Files must be 2 MB or smaller'));
      }
      return next(AppError.badRequest(`Upload error: ${err.message}`));
    }
    next(err);
  });
};

/**
 * POST /uploads/document?restaurantId=… (multipart, field "file"): GSTIN / FSSAI certificates (Prompt 23).
 * Who: whoever may edit billing settings (Owner, platform admins).
 */
uploadsRoutes.post(
  '/document',
  authenticate,
  validate({ query: uploadImageQuerySchema }),
  ridFromQuery,
  requireRestaurantRole(),
  requirePermission(Permission.BILLING_SETTINGS),
  uploadRateLimit,
  parseDocument,
  asyncHandler(ctrl.uploadDocument),
);
