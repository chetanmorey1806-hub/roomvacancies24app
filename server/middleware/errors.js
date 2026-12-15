import multer from 'multer';
import { AppError } from '../utils/errors.js';

export const notFound = () => { throw new AppError(404, 'Not found.'); };

export function handleError(err, req, res, next) {
  if (res.headersSent) return next(err);
  let { status = 500, message, field, code } = err;
  if (err instanceof multer.MulterError) {
    status = 400;
    field = 'media';
    message = { LIMIT_FILE_SIZE: 'That file is too large.', LIMIT_UNEXPECTED_FILE: 'Too many files.', LIMIT_FILE_COUNT: 'Too many files.' }[err.code] ?? 'The files could not be read.';
  } else if (!(err instanceof AppError)) {
    code = undefined;
    message = status < 500 ? 'That request could not be read.' : 'Something went wrong on our side. Try again.';
    if (status >= 500) console.error(`${new Date().toISOString()} ${req.method} ${req.path}`, err);
  }
  res.status(status).json({ success: false, error: { message, field, code } });
}
