import type { RequestHandler } from 'express';

/**
 * Express 5 makes `req.query` a getter that re-parses the URL on every access, so in-place
 * changes (hpp) and replacements (validate) are lost. Turn it into a plain writable property once.
 */
export const materializeQuery: RequestHandler = (req, _res, next) => {
  setRequestQuery(req, { ...req.query });
  next();
};

export function setRequestQuery(req: Parameters<RequestHandler>[0], value: unknown): void {
  Object.defineProperty(req, 'query', {
    value,
    writable: true,
    configurable: true,
    enumerable: true,
  });
}
