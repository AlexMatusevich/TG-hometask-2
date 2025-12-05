import Redis from 'ioredis';
import crypto from 'crypto';
import { AddressValidationResponse } from '../address/address.types';
import { ICache, CacheStats } from './cache.interface';
import { logger } from '../../shared/utils';

/**
 * Redis cache implementation using ioredis
 * Suitable for multi-instance deployments and production environments
 */
export class RedisCacheService implements ICache {
  private client: Redis;
  private hitCount = 0;
  private missCount = 0;
  private readonly ttlSeconds: number;
  private readonly keyPrefix = 'addr:';

  constructor(redisUrl: string, options?: { ttlSeconds?: number }) {
    this.ttlSeconds = options?.ttlSeconds ?? 3600;

    this.client = new Redis(redisUrl, {
      maxRetriesPerRequest: 3,
      retryStrategy: (times: number) => {
        if (times > 3) {
          logger.error('Redis connection failed after 3 retries');
          return null;
        }
        return Math.min(times * 100, 3000);
      },
      lazyConnect: true,
    });

    this.client.on('connect', () => {
      logger.info('Redis cache connected');
    });

    this.client.on('error', (err: Error) => {
      logger.error('Redis cache error', { error: err.message });
    });

    this.client.on('close', () => {
      logger.warn('Redis cache connection closed');
    });

    this.client.connect().catch((err: Error) => {
      logger.error('Failed to connect to Redis', { error: err.message });
    });
  }

  private generateKey(address: string): string {
    const normalized = address.toLowerCase().trim().replace(/\s+/g, ' ');
    const hash = crypto.createHash('md5').update(normalized).digest('hex');
    return `${this.keyPrefix}${hash}`;
  }

  async get(address: string): Promise<AddressValidationResponse | undefined> {
    try {
      const key = this.generateKey(address);
      const data = await this.client.get(key);

      if (data) {
        this.hitCount++;
        return JSON.parse(data) as AddressValidationResponse;
      }

      this.missCount++;
      return undefined;
    } catch (error) {
      logger.error('Redis get error', {
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      this.missCount++;
      return undefined;
    }
  }

  async set(address: string, result: AddressValidationResponse): Promise<void> {
    try {
      const key = this.generateKey(address);
      await this.client.setex(key, this.ttlSeconds, JSON.stringify(result));
    } catch (error) {
      logger.error('Redis set error', {
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }

  async delete(address: string): Promise<boolean> {
    try {
      const key = this.generateKey(address);
      const deleted = await this.client.del(key);
      return deleted > 0;
    } catch (error) {
      logger.error('Redis delete error', {
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      return false;
    }
  }

  async clear(): Promise<void> {
    try {
      const keys = await this.client.keys(`${this.keyPrefix}*`);
      if (keys.length > 0) {
        await this.client.del(...keys);
      }
      this.hitCount = 0;
      this.missCount = 0;
    } catch (error) {
      logger.error('Redis clear error', {
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }

  getStats(): CacheStats {
    const total = this.hitCount + this.missCount;
    const hitRate = total > 0 ? ((this.hitCount / total) * 100).toFixed(2) : '0.00';

    return {
      keys: -1,
      hits: this.hitCount,
      misses: this.missCount,
      hitRate,
    };
  }

  async isHealthy(): Promise<boolean> {
    try {
      const result = await this.client.ping();
      return result === 'PONG';
    } catch {
      return false;
    }
  }

  async getKeyCount(): Promise<number> {
    try {
      const keys = await this.client.keys(`${this.keyPrefix}*`);
      return keys.length;
    } catch {
      return 0;
    }
  }

  async disconnect(): Promise<void> {
    await this.client.quit();
  }
}
