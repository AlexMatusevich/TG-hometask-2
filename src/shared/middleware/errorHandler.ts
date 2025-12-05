import { Request, Response, NextFunction } from 'express';
import { ErrorResponse } from '../../modules/address/address.types';
import { logger } from '../utils/logger';
import { env } from '../config/env';

/**
 * Global error handler middleware
 */
export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  logger.error('Unhandled error', {
    error: err.message,
    stack: err.stack,
    name: err.name,
  });

  const errorResponse: ErrorResponse = {
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred',
      details: env.isDevelopment ? [err.message] : undefined,
    },
  };

  res.status(500).json(errorResponse);
}
