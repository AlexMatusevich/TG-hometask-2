import rateLimit from 'express-rate-limit';
import { Request, Response } from 'express';
import { ErrorResponse } from '../../modules/address/address.types';
import { env } from '../config/env';

/**
 * Rate limiting configuration for the API.
 * Protects against abuse and ensures fair usage.
 */

/**
 * Creates a custom handler for rate limit exceeded
 */
const createRateLimitHandler = (limit: number, windowMs: number) => {
  return (_req: Request, res: Response): void => {
    const errorResponse: ErrorResponse = {
      success: false,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many requests. Please try again later.',
        details: [
          `Rate limit: ${limit} requests per ${windowMs / 1000} seconds`,
        ],
      },
    };

    res.status(429).json(errorResponse);
  };
};

/**
 * Standard rate limiter for general API endpoints
 */
export const standardRateLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max: env.RATE_LIMIT_MAX,
  message: 'Too many requests',
  standardHeaders: true,
  legacyHeaders: false,
  handler: createRateLimitHandler(env.RATE_LIMIT_MAX, env.RATE_LIMIT_WINDOW_MS),
  skip: (req: Request): boolean => {
    return req.path === '/health' || env.isTest;
  },
  validate: { xForwardedForHeader: false },
});

/**
 * Stricter rate limiter for validation endpoint
 */
export const strictRateLimiter = rateLimit({
  windowMs: env.VALIDATION_RATE_LIMIT_WINDOW_MS,
  max: env.VALIDATION_RATE_LIMIT_MAX,
  message: 'Too many validation requests',
  standardHeaders: true,
  legacyHeaders: false,
  handler: createRateLimitHandler(env.VALIDATION_RATE_LIMIT_MAX, env.VALIDATION_RATE_LIMIT_WINDOW_MS),
  skip: (): boolean => env.isTest,
  validate: { xForwardedForHeader: false },
});

/**
 * Burst rate limiter - stricter short-term limit
 */
export const burstRateLimiter = rateLimit({
  windowMs: env.BURST_RATE_LIMIT_WINDOW_MS,
  max: env.BURST_RATE_LIMIT_MAX,
  message: 'Too many requests in a short period',
  standardHeaders: true,
  legacyHeaders: false,
  handler: createRateLimitHandler(env.BURST_RATE_LIMIT_MAX, env.BURST_RATE_LIMIT_WINDOW_MS),
  skip: (): boolean => env.isTest,
  validate: { xForwardedForHeader: false },
});

export const apiRateLimiter = standardRateLimiter;
export const validationRateLimiter = strictRateLimiter;
