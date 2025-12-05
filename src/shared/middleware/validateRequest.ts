import { z } from 'zod';
import { Request, Response, NextFunction, RequestHandler } from 'express';
import { ErrorResponse } from '../../modules/address/address.types';

/**
 * Generic request validation middleware using Zod schemas
 *
 * This middleware:
 * 1. Validates request body against the provided Zod schema
 * 2. Returns typed, validated data by mutating req.body
 * 3. Returns consistent error responses for validation failures
 *
 * @param schema - Zod schema to validate request body against
 * @returns Express middleware function
 */
export function validateRequest<T>(schema: z.ZodType<T>): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      const errorResponse: ErrorResponse = {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid request data',
          details: formatZodErrors(result.error),
        },
      };
      res.status(400).json(errorResponse);
      return;
    }

    // Replace body with validated and transformed data
    req.body = result.data;
    next();
  };
}

/**
 * Format Zod errors into human-readable strings
 */
function formatZodErrors(error: z.ZodError): string[] {
  return error.issues.map(issue => {
    const path = issue.path.map(String).join('.');
    const field = path || 'request';
    return `${field}: ${issue.message}`;
  });
}
