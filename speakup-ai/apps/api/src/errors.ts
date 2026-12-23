import type { ErrorRequestHandler, RequestHandler } from 'express';
import multer from 'multer';
import { ZodError } from 'zod';

export type ErrorCode =
  | 'BAD_REQUEST' | 'UNAUTHORIZED' | 'FORBIDDEN' | 'NOT_FOUND' | 'CONFLICT' | 'TOO_LARGE' | 'RATE_LIMITED' | 'CONSENT_REQUIRED'
  | 'NO_SPEECH' | 'AUDIO_UNREADABLE' | 'STT_UNAVAILABLE' | 'LLM_UNAVAILABLE' | 'TTS_UNAVAILABLE' | 'INTERNAL';

export class AppError extends Error {
  constructor(readonly status: number, readonly code: ErrorCode, message: string) {
    super(message);
  }
}

export const notFound = (what: string) => new AppError(404, 'NOT_FOUND', `${what} was not found.`);
export const badRequest = (message: string) => new AppError(400, 'BAD_REQUEST', message);

export function toAppError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  if (err instanceof ZodError) {
    const issue = err.issues[0];
    return badRequest(issue ? `${issue.path.join('.') || 'Request'}: ${issue.message}` : 'Invalid request.');
  }
  if (err instanceof multer.MulterError) {
    return err.code === 'LIMIT_FILE_SIZE' ? new AppError(413, 'TOO_LARGE', 'That recording is too large to process.') : badRequest('The upload could not be read.');
  }
  const status = (err as { status?: number } | null)?.status;
  if (status === 413) return new AppError(413, 'TOO_LARGE', 'That request is too large.');
  if (status === 400) return badRequest('The request could not be read.');
  return new AppError(500, 'INTERNAL', 'Something went wrong on the server. Try again.');
}

export const missingRoute: RequestHandler = (_req, _res, next) => next(new AppError(404, 'NOT_FOUND', 'That address does not exist.'));

export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  const e = toAppError(err);
  if (e.status >= 500 && !(err instanceof AppError)) console.error(`${req.method} ${req.path} failed:`, err);
  if (res.headersSent) return next(err);
  res.status(e.status).json({ error: { code: e.code, message: e.message } });
};
