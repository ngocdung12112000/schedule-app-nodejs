import { Request, Response, NextFunction } from 'express';
import { logger } from '../utils/logger';

export function requestLogger(req: Request, res: Response, next: NextFunction) {
  const start = Date.now();
  const log = logger.child({ correlationId: req.correlationId });

  log.info({ method: req.method, url: req.url }, 'incoming request');

  res.on('finish', () => {
    const ms = Date.now() - start;
    log.info({ method: req.method, url: req.url, status: res.statusCode, ms }, 'request completed');
  });

  next();
}
