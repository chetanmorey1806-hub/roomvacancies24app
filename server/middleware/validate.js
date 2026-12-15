import { AppError } from '../utils/errors.js';

export function parse(schema, value) {
  const result = schema.safeParse(value ?? {});
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  throw new AppError(400, issue.message, { field: issue.path.join('.') || undefined, code: 'VALIDATION' });
}
export const body = (schema) => (req, res, next) => { req.input = parse(schema, req.body); next(); };
export const search = (schema) => (req, res, next) => { req.input = parse(schema, req.query); next(); };
