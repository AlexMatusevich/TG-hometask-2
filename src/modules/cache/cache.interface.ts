import { AddressValidationResponse } from '../address/address.types';

/**
 * Cache statistics
 */
export interface CacheStats {
  keys: number;
  hits: number;
  misses: number;
  hitRate: string;
}

/**
 * Cache service interface
 * Abstracts cache implementation to support multiple backends (memory, Redis, etc.)
 */
export interface ICache {
  /**
   * Get a cached validation result by address
   */
  get(address: string): Promise<AddressValidationResponse | undefined>;

  /**
   * Cache a validation result
   */
  set(address: string, result: AddressValidationResponse): Promise<void>;

  /**
   * Delete a specific cached entry
   */
  delete(address: string): Promise<boolean>;

  /**
   * Clear the entire cache
   */
  clear(): Promise<void>;

  /**
   * Get cache statistics
   */
  getStats(): CacheStats;

  /**
   * Check if cache is connected/healthy
   */
  isHealthy(): Promise<boolean>;
}
