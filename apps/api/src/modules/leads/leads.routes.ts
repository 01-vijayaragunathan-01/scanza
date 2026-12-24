import { Permission } from '@scanzaa/shared';
import {
  createLeadNoteSchema,
  LEAD_FILE_MAX_BYTES,
  listRequestsQuerySchema,
  saveRequestSchema,
} from '@scanzaa/shared';
import { Router, type RequestHandler } from 'express';
import multer from 'multer';
import { AppError } from '../../utils/AppError';
import { createRateLimiter } from '../../middlewares/rateLimit';
import { authenticate } from '../../middlewares/authenticate';
import { requirePermission } from '../../middlewares/guards';
import { publicLeadLimit } from '../../middlewares/rateLimit';
import { validate } from '../../middlewares/validate';
import { asyncHandler } from '../../utils/asyncHandler';
import * as ctrl from './leads.controller';
import {
  createLeadSchema,
  idParamSchema,
  listLeadsQuerySchema,
  publicLeadSchema,
  updateLeadSchema,
} from './leads.schema';

/** /leads — SUPER_ADMIN, ADMIN (all leads), SALES_EXECUTIVE (own leads). */
export const leadsRoutes: Router = Router();

leadsRoutes.use(authenticate, requirePermission(Permission.LEADS_MANAGE));

leadsRoutes.get('/', validate({ query: listLeadsQuerySchema }), asyncHandler(ctrl.list));
leadsRoutes.get('/assignees', asyncHandler(ctrl.assignees));
leadsRoutes.post('/', validate({ body: createLeadSchema }), asyncHandler(ctrl.create));
leadsRoutes.get('/:id', validate({ params: idParamSchema }), asyncHandler(ctrl.get));
leadsRoutes.patch(
  '/:id',
  validate({ params: idParamSchema, body: updateLeadSchema }),
  asyncHandler(ctrl.update),
);
// Converting starts website creation, so it needs the restaurant-create permission (admins only).
leadsRoutes.post(
  '/:id/convert',
  requirePermission(Permission.RESTAURANT_CREATE_DELETE),
  validate({ params: idParamSchema }),
  asyncHandler(ctrl.convert),
);

// ---------- website requests and notes (Prompt 35) ----------
leadsRoutes.get('/:id/request', validate({ params: idParamSchema }), asyncHandler(ctrl.getRequest));
leadsRoutes.put(
  '/:id/request',
  validate({ params: idParamSchema, body: saveRequestSchema }),
  asyncHandler(ctrl.saveRequest),
);
leadsRoutes.post(
  '/:id/request/submit',
  validate({ params: idParamSchema }),
  asyncHandler(ctrl.submitRequest),
);
// Picking a request up is the team's job (whoever may create websites).
leadsRoutes.post(
  '/:id/request/start',
  requirePermission(Permission.RESTAURANT_CREATE_DELETE),
  validate({ params: idParamSchema }),
  asyncHandler(ctrl.startRequest),
);
leadsRoutes.get('/:id/notes', validate({ params: idParamSchema }), asyncHandler(ctrl.listNotes));
leadsRoutes.post(
  '/:id/notes',
  validate({ params: idParamSchema, body: createLeadNoteSchema }),
  asyncHandler(ctrl.addNote),
);

const leadFile = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: LEAD_FILE_MAX_BYTES, files: 1, fields: 5, parts: 6 },
  fileFilter: (_req, file, cb) => {
    if (['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(file.mimetype)) {
      cb(null, true);
    } else cb(AppError.badRequest('Only PDF, JPG, PNG or WebP files are allowed'));
  },
}).single('file');
const parseLeadFile: RequestHandler = (req, res, next) => {
  leadFile(req, res, (err: unknown) => {
    if (!err) return next();
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      return next(new AppError(413, 'PAYLOAD_TOO_LARGE', 'Files must be 10 MB or smaller'));
    }
    next(err instanceof multer.MulterError ? AppError.badRequest(err.message) : err);
  });
};
leadsRoutes.post(
  '/:id/files',
  createRateLimiter({ windowMs: 60_000, limit: 30 }),
  validate({ params: idParamSchema }),
  parseLeadFile,
  asyncHandler(ctrl.addFile),
);

/** /platform/requests — the Scanzaa team's queue of website requests (Super Admin, Admin). */
export const requestsRoutes: Router = Router();
requestsRoutes.get(
  '/',
  authenticate,
  requirePermission(Permission.RESTAURANT_CREATE_DELETE),
  validate({ query: listRequestsQuerySchema }),
  asyncHandler(ctrl.listRequests),
);

/** /public/leads — the landing page's "Get a demo" form (no sign-in; rate-limited, honeypot + timing checks). */
export const publicLeadsRoutes: Router = Router();

publicLeadsRoutes.post(
  '/',
  publicLeadLimit,
  validate({ body: publicLeadSchema }),
  asyncHandler(ctrl.createPublic),
);
