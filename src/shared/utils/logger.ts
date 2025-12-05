import winston from 'winston';
import { env } from '../config/env';

/**
 * Application logger using Winston
 *
 * Features:
 * - JSON format in production (Datadog-compatible)
 * - Colorized, human-readable format in development
 * - Configurable log level via LOG_LEVEL env variable
 * - Service name metadata for filtering
 */
const { combine, timestamp, printf, colorize, json, errors } = winston.format;

/**
 * Custom format for development - human-readable logs
 */
const devFormat = printf(({ level, message, timestamp, stack, ...meta }) => {
  const metaStr = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
  const stackStr = stack ? `\n${stack}` : '';
  return `${timestamp} [${level}]: ${message}${metaStr}${stackStr}`;
});

/**
 * Create the Winston logger instance
 */
export const logger = winston.createLogger({
  level: env.LOG_LEVEL || 'info',
  defaultMeta: {
    service: 'address-validation-api',
  },
  format: combine(
    errors({ stack: true }),
    timestamp({ format: 'YYYY-MM-DD HH:mm:ss' })
  ),
  transports: [
    new winston.transports.Console({
      format: env.isProduction
        ? combine(json()) // JSON format for production (Datadog, etc.)
        : combine(colorize(), devFormat), // Colorized for development
    }),
  ],
});

/**
 * Log levels reference:
 * - error: Runtime errors that need immediate attention
 * - warn: Unusual situations that might indicate a problem
 * - info: Important business events, startup/shutdown messages
 * - debug: Detailed information for debugging
 */

/**
 * Create a child logger with additional context
 * Useful for request-scoped logging
 */
export function createChildLogger(context: Record<string, unknown>) {
  return logger.child(context);
}

/**
 * Middleware-compatible request logger
 */
export function logRequest(
  method: string,
  path: string,
  statusCode?: number,
  duration?: number
) {
  const meta: Record<string, unknown> = { method, path };
  if (statusCode !== undefined) {
    meta.statusCode = statusCode;
  }
  if (duration !== undefined) {
    meta.durationMs = duration;
  }
  logger.info('HTTP Request', meta);
}
