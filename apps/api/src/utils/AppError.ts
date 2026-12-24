/** Machine-readable error codes returned in `error.code`. Extend as modules need. */
export type ErrorCode =
  | 'BAD_REQUEST'
  | 'VALIDATION_ERROR'
  | 'INVALID_JSON'
  | 'UNAUTHORIZED'
  | 'INVALID_CREDENTIALS'
  | 'TOKEN_EXPIRED'
  | 'ACCOUNT_DISABLED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'RESTAURANT_UNAVAILABLE'
  | 'RESTAURANT_NOT_PUBLISHED'
  | 'TABLE_UNAVAILABLE'
  | 'ORDERING_DISABLED'
  | 'KIOSK_ORDERING_OFF'
  | 'KIOSK_LIMIT'
  | 'KIOSK_NOT_PAIRED'
  | 'INVALID_PAIRING_CODE'
  | 'DECLARATION_REQUIRED'
  | 'DISH_UNAVAILABLE'
  | 'INVALID_OPTION'
  // 2026-12-24: where an account may sign in
  | 'USE_RESTAURANT_SITE'
  | 'USE_SCANZAA_APP'
  | 'NOT_THIS_RESTAURANT'
  | 'INVALID_WAITER'
  | 'CONFLICT'
  | 'PAYLOAD_TOO_LARGE'
  | 'RATE_LIMITED'
  | 'SERVICE_UNAVAILABLE'
  | 'INTERNAL_ERROR';

/** Operational error: thrown anywhere, turned into the unified error response by errorHandler. */
export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: ErrorCode,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }

  static badRequest(message = 'Bad request', details?: unknown) {
    return new AppError(400, 'BAD_REQUEST', message, details);
  }
  static unauthorized(message = 'Authentication required') {
    return new AppError(401, 'UNAUTHORIZED', message);
  }
  static forbidden(message = 'You do not have permission to do this') {
    return new AppError(403, 'FORBIDDEN', message);
  }
  static notFound(message = 'Resource not found') {
    return new AppError(404, 'NOT_FOUND', message);
  }
  static conflict(message = 'Conflict', details?: unknown) {
    return new AppError(409, 'CONFLICT', message, details);
  }
  static serviceUnavailable(message = 'Service unavailable') {
    return new AppError(503, 'SERVICE_UNAVAILABLE', message);
  }
}
