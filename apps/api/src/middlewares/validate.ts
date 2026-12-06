import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';
import { AppError } from '../utils/AppError';
import { setRequestQuery } from './materializeQuery';

type Schemas = { body?: ZodType; query?: ZodType; params?: ZodType };
type Part = keyof Schemas;

/**
 * Validates and replaces req.body / req.query / req.params with the parsed (coerced, stripped) values.
 * On failure throws 400 VALIDATION_ERROR with details: [{ location, path, message }].
 */
export function validate(schemas: Schemas): RequestHandler {
  return (req, _res, next) => {
    const details: { location: Part; path: string; message: string }[] = [];
    const parsed: Partial<Record<Part, unknown>> = {};

    for (const part of ['params', 'query', 'body'] as const) {
      const schema = schemas[part];
      if (!schema) continue;
      const result = schema.safeParse(req[part] ?? {});
      if (result.success) {
        parsed[part] = result.data;
      } else {
        for (const issue of result.error.issues) {
          details.push({ location: part, path: issue.path.join('.'), message: issue.message });
        }
      }
    }

    if (details.length > 0) {
      next(new AppError(400, 'VALIDATION_ERROR', 'Request validation failed', details));
      return;
    }

    if ('body' in parsed) req.body = parsed.body;
    if ('query' in parsed) setRequestQuery(req, parsed.query);
    if ('params' in parsed) req.params = parsed.params as typeof req.params;
    next();
  };
}
