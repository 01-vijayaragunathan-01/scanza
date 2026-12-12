import type { Response } from 'express';
import type { ErrorCode } from './AppError';

/** Unified response shape (SCANZAA.md Rule 12). */
export type ApiSuccess<T> = { success: true; data: T; meta?: Record<string, unknown> };
export type ApiFailure = {
  success: false;
  error: { code: ErrorCode; message: string; details?: unknown; requestId?: string };
};

export function ok<T>(res: Response, data: T, status = 200, meta?: Record<string, unknown>) {
  const body: ApiSuccess<T> = meta ? { success: true, data, meta } : { success: true, data };
  return res.status(status).json(body);
}

export function fail(
  res: Response,
  status: number,
  code: ErrorCode,
  message: string,
  details?: unknown,
) {
  const requestId = res.locals.requestId as string | undefined;
  const error: ApiFailure['error'] = { code, message };
  if (details !== undefined) error.details = details;
  if (requestId) error.requestId = requestId;
  return res.status(status).json({ success: false, error } satisfies ApiFailure);
}
