import { AppError } from '../utils/AppError.js';

/**
 * Validate req.body (or specified target) using a Zod schema.
 * @param {import('zod').ZodSchema} schema
 * @param {'body' | 'query' | 'params'} [target='body']
 */
export function validate(schema, target = 'body') {
  return (req, _res, next) => {
    const result = schema.safeParse(req[target]);
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }));
      return next(
        new AppError(400, 'VALIDATION_ERROR', details[0]?.message || 'Invalid input', details)
      );
    }
    req[target] = result.data;
    return next();
  };
}
