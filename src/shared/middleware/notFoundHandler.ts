import { Request, Response } from 'express';
import { ErrorResponse } from '../../modules/address/address.types';
import { logger } from '../utils/logger';

/**
 * 404 Not Found handler middleware
 *
 * Catches requests to undefined routes and returns a consistent 404 response.
 */
export function notFoundHandler(req: Request, res: Response): void {
  logger.warn('Route not found', {
    method: req.method,
    path: req.path,
    ip: req.ip,
  });

  const errorResponse: ErrorResponse = {
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: `Endpoint ${req.method} ${req.path} not found`,
    },
  };

  res.status(404).json(errorResponse);
}
