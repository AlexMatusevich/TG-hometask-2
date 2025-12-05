import { z } from 'zod';

/**
 * Zod schema for environment variables validation
 * Provides type-safe, validated configuration
 */
export const envSchema = z.object({
  // Server
  PORT: z.coerce.number().min(1).max(65535).default(3000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),

  // CORS
  CORS_ORIGIN: z.string().default('*'),

  // Logging
  LOG_LEVEL: z.enum(['error', 'warn', 'info', 'debug']).default('info'),

  // Rate limiting - Global
  RATE_LIMIT_WINDOW_MS: z.coerce.number().positive().default(60000),
  RATE_LIMIT_MAX: z.coerce.number().positive().default(100),

  // Rate limiting - Validation endpoint
  VALIDATION_RATE_LIMIT_WINDOW_MS: z.coerce.number().positive().default(60000),
  VALIDATION_RATE_LIMIT_MAX: z.coerce.number().positive().default(30),

  // Rate limiting - Burst protection
  BURST_RATE_LIMIT_WINDOW_MS: z.coerce.number().positive().default(10000),
  BURST_RATE_LIMIT_MAX: z.coerce.number().positive().default(10),

  // Cache
  CACHE_TTL_SECONDS: z.coerce.number().positive().default(3600),

  // External APIs
  CENSUS_API_URL: z
    .string()
    .url()
    .default('https://geocoding.geo.census.gov/geocoder/locations/onelineaddress'),

  // Redis (required)
  REDIS_URL: z.string().regex(/^rediss?:\/\/.+/, 'Invalid Redis URL format'),
});

/**
 * Inferred type from the env schema
 */
export type EnvConfig = z.infer<typeof envSchema>;
