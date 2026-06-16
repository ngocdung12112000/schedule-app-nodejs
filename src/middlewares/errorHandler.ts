import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../utils/errors';
import { logger } from '../utils/logger';

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  const correlationId = req.correlationId ?? 'unknown';
  const log = logger.child({ correlationId });

  if (err instanceof ZodError) {
    log.warn({ issues: err.issues }, 'validation error');
    return res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      message: 'Invalid request payload',
      details: err.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
      correlationId,
    });
  }

  if (err instanceof AppError) {
    log.warn({ code: err.code, message: err.message }, 'app error');
    return res.status(err.statusCode).json({
      success: false,
      code: err.code,
      message: err.message,
      correlationId,
    });
  }

  log.error({ err }, 'unexpected error');
  return res.status(500).json({
    success: false,
    code: 'INTERNAL_ERROR',
    message: 'An unexpected error occurred',
    correlationId,
  });
}
