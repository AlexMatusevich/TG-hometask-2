import { RedisCacheService } from './redis-cache.service';
import { ValidationStatus, AddressValidationResponse } from '../address/address.types';

// Mock ioredis
const mockRedisClient = {
  get: jest.fn(),
  setex: jest.fn(),
  del: jest.fn(),
  keys: jest.fn(),
  ping: jest.fn(),
  quit: jest.fn(),
  on: jest.fn(),
  connect: jest.fn().mockResolvedValue(undefined),
};

jest.mock('ioredis', () => {
  return jest.fn().mockImplementation(() => mockRedisClient);
});

// Mock logger
jest.mock('../../shared/utils', () => ({
  logger: {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

describe('RedisCacheService', () => {
  let cacheService: RedisCacheService;

  const mockResponse: AddressValidationResponse = {
    success: true,
    originalAddress: '123 Main St, San Francisco, CA 94102',
    structuredAddress: {
      streetNumber: '123',
      streetName: 'Main St',
      unit: null,
      city: 'San Francisco',
      state: 'CA',
      zipCode: '94102',
    },
    formattedAddress: '123 Main St, San Francisco, CA 94102',
    status: ValidationStatus.VALID,
    confidence: 95,
    corrections: [],
    messages: [],
  };

  beforeEach(() => {
    jest.clearAllMocks();
    cacheService = new RedisCacheService('redis://localhost:6379', { ttlSeconds: 60 });
  });

  describe('set and get', () => {
    it('should cache and retrieve a response', async () => {
      mockRedisClient.get.mockResolvedValue(JSON.stringify(mockResponse));

      await cacheService.set('123 Main St', mockResponse);
      const result = await cacheService.get('123 Main St');

      expect(mockRedisClient.setex).toHaveBeenCalled();
      expect(result).toEqual(mockResponse);
    });

    it('should return undefined for non-existent key', async () => {
      mockRedisClient.get.mockResolvedValue(null);

      const result = await cacheService.get('non-existent address');
      expect(result).toBeUndefined();
    });

    it('should normalize address keys (case insensitive)', async () => {
      await cacheService.set('123 MAIN ST', mockResponse);
      await cacheService.set('123 main st', mockResponse);

      // Both should generate the same key, so setex should be called twice with same key pattern
      const calls = mockRedisClient.setex.mock.calls;
      expect(calls[0][0]).toBe(calls[1][0]); // Same key
    });

    it('should normalize address keys (whitespace)', async () => {
      await cacheService.set('123  Main   St', mockResponse);
      await cacheService.set('123 Main St', mockResponse);

      const calls = mockRedisClient.setex.mock.calls;
      expect(calls[0][0]).toBe(calls[1][0]); // Same key
    });

    it('should handle Redis get errors gracefully', async () => {
      mockRedisClient.get.mockRejectedValue(new Error('Redis connection error'));

      const result = await cacheService.get('123 Main St');
      expect(result).toBeUndefined();
    });

    it('should handle Redis set errors gracefully', async () => {
      mockRedisClient.setex.mockRejectedValue(new Error('Redis connection error'));

      // Should not throw
      await expect(cacheService.set('123 Main St', mockResponse)).resolves.toBeUndefined();
    });
  });

  describe('delete', () => {
    it('should delete a cached entry', async () => {
      mockRedisClient.del.mockResolvedValue(1);

      const deleted = await cacheService.delete('123 Main St');
      expect(deleted).toBe(true);
      expect(mockRedisClient.del).toHaveBeenCalled();
    });

    it('should return false when deleting non-existent key', async () => {
      mockRedisClient.del.mockResolvedValue(0);

      const deleted = await cacheService.delete('non-existent');
      expect(deleted).toBe(false);
    });

    it('should handle Redis delete errors gracefully', async () => {
      mockRedisClient.del.mockRejectedValue(new Error('Redis connection error'));

      const deleted = await cacheService.delete('123 Main St');
      expect(deleted).toBe(false);
    });
  });

  describe('clear', () => {
    it('should clear all cached entries with prefix', async () => {
      mockRedisClient.keys.mockResolvedValue(['addr:key1', 'addr:key2']);
      mockRedisClient.del.mockResolvedValue(2);

      await cacheService.clear();

      expect(mockRedisClient.keys).toHaveBeenCalledWith('addr:*');
      expect(mockRedisClient.del).toHaveBeenCalledWith('addr:key1', 'addr:key2');
    });

    it('should handle empty key list', async () => {
      mockRedisClient.keys.mockResolvedValue([]);

      await cacheService.clear();

      expect(mockRedisClient.keys).toHaveBeenCalledWith('addr:*');
      expect(mockRedisClient.del).not.toHaveBeenCalled();
    });

    it('should reset statistics', async () => {
      mockRedisClient.get.mockResolvedValue(JSON.stringify(mockResponse));
      await cacheService.get('address1'); // hit

      mockRedisClient.get.mockResolvedValue(null);
      await cacheService.get('non-existent'); // miss

      mockRedisClient.keys.mockResolvedValue([]);
      await cacheService.clear();

      const stats = cacheService.getStats();
      expect(stats.hits).toBe(0);
      expect(stats.misses).toBe(0);
    });
  });

  describe('getStats', () => {
    it('should track cache hits', async () => {
      mockRedisClient.get.mockResolvedValue(JSON.stringify(mockResponse));

      await cacheService.get('address1');
      await cacheService.get('address1');

      const stats = cacheService.getStats();
      expect(stats.hits).toBe(2);
    });

    it('should track cache misses', async () => {
      mockRedisClient.get.mockResolvedValue(null);

      await cacheService.get('non-existent1');
      await cacheService.get('non-existent2');

      const stats = cacheService.getStats();
      expect(stats.misses).toBe(2);
    });

    it('should calculate hit rate', async () => {
      mockRedisClient.get
        .mockResolvedValueOnce(JSON.stringify(mockResponse)) // hit
        .mockResolvedValueOnce(JSON.stringify(mockResponse)) // hit
        .mockResolvedValueOnce(null); // miss

      await cacheService.get('address1');
      await cacheService.get('address1');
      await cacheService.get('non-existent');

      const stats = cacheService.getStats();
      expect(parseFloat(stats.hitRate)).toBeCloseTo(66.67, 1);
    });

    it('should return 0 hit rate when no requests', () => {
      const stats = cacheService.getStats();
      expect(stats.hitRate).toBe('0.00');
    });

    it('should return -1 for keys (Redis does not track easily)', () => {
      const stats = cacheService.getStats();
      expect(stats.keys).toBe(-1);
    });
  });

  describe('isHealthy', () => {
    it('should return true when Redis responds to ping', async () => {
      mockRedisClient.ping.mockResolvedValue('PONG');

      const healthy = await cacheService.isHealthy();
      expect(healthy).toBe(true);
    });

    it('should return false when Redis ping fails', async () => {
      mockRedisClient.ping.mockRejectedValue(new Error('Connection refused'));

      const healthy = await cacheService.isHealthy();
      expect(healthy).toBe(false);
    });

    it('should return false when Redis returns unexpected response', async () => {
      mockRedisClient.ping.mockResolvedValue('ERROR');

      const healthy = await cacheService.isHealthy();
      expect(healthy).toBe(false);
    });
  });

  describe('getKeyCount', () => {
    it('should return count of keys with prefix', async () => {
      mockRedisClient.keys.mockResolvedValue(['addr:key1', 'addr:key2', 'addr:key3']);

      const count = await cacheService.getKeyCount();
      expect(count).toBe(3);
    });

    it('should return 0 when no keys exist', async () => {
      mockRedisClient.keys.mockResolvedValue([]);

      const count = await cacheService.getKeyCount();
      expect(count).toBe(0);
    });

    it('should return 0 on error', async () => {
      mockRedisClient.keys.mockRejectedValue(new Error('Redis error'));

      const count = await cacheService.getKeyCount();
      expect(count).toBe(0);
    });
  });

  describe('disconnect', () => {
    it('should close the Redis connection', async () => {
      mockRedisClient.quit.mockResolvedValue('OK');

      await cacheService.disconnect();
      expect(mockRedisClient.quit).toHaveBeenCalled();
    });
  });

  describe('key normalization', () => {
    it('should treat similar addresses as the same key', async () => {
      const addresses = [
        '123 Main Street',
        '123 MAIN STREET',
        '123 main street',
        '  123  Main  Street  ',
      ];

      for (const addr of addresses) {
        await cacheService.set(addr, mockResponse);
      }

      // All should generate the same key
      const calls = mockRedisClient.setex.mock.calls;
      const keys = calls.map((call: unknown[]) => call[0]);
      expect(new Set(keys).size).toBe(1); // All keys should be identical
    });
  });
});
