import { envSchema, EnvConfig } from './env.schema';

function parseEnv(): EnvConfig & {
  isDevelopment: boolean;
  isProduction: boolean;
  isTest: boolean;
} {
  const result = envSchema.safeParse(process.env);

  if (!result.success) {
    const errors = result.error.issues.map(issue =>
      `${issue.path.map(String).join('.')}: ${issue.message}`
    );
    throw new Error(`Environment validation failed:\n${errors.join('\n')}`);
  }

  const config = result.data;

  return {
    ...config,
    isDevelopment: config.NODE_ENV === 'development',
    isProduction: config.NODE_ENV === 'production',
    isTest: config.NODE_ENV === 'test',
  };
}

export const env = parseEnv();

export type { EnvConfig };

export function validateEnv(): void {}
