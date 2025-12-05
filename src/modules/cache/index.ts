import { ICache } from './cache.interface';
import { RedisCacheService } from './redis-cache.service';
import { env } from '../../shared/config';
import { logger } from '../../shared/utils';

// Re-export types and interfaces
export { ICache, CacheStats } from './cache.interface';
export { RedisCacheService } from './redis-cache.service';

/**
 * Create the Redis cache service
 * Requires REDIS_URL to be set in environment
 */
export function createCacheService(): ICache {
  if (!env.REDIS_URL) {
    throw new Error('REDIS_URL environment variable is required');
  }

  logger.info('Using Redis cache', { url: env.REDIS_URL.replace(/\/\/.*@/, '//***@') });
  return new RedisCacheService(env.REDIS_URL, {
    ttlSeconds: env.CACHE_TTL_SECONDS,
  });
}

// Singleton instance
let cacheInstance: ICache | null = null;

/**
 * Get the singleton cache instance
 */
export function getCacheService(): ICache {
  if (!cacheInstance) {
    cacheInstance = createCacheService();
  }
  return cacheInstance;
}

/**
 * Reset the cache instance (useful for testing)
 */
export function resetCacheService(): void {
  cacheInstance = null;
}
