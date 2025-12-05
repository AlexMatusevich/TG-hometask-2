import { AddressValidationService } from './address.service';
import { ValidationStatus } from './address.types';
import { GeocodingResult } from '../geocoding';

// Define mock cache object that will be shared
const mockCache = {
  get: jest.fn(),
  set: jest.fn(),
  delete: jest.fn(),
  clear: jest.fn(),
  getStats: jest.fn().mockReturnValue({ keys: 0, hits: 0, misses: 0, hitRate: '0.00' }),
  isHealthy: jest.fn().mockResolvedValue(true),
};

// Define mock geocoding service
const mockGeocodingService = {
  validateAddress: jest.fn(),
  getStats: jest.fn(() => ({ requestCount: 0 })),
  getCircuitBreakerStats: jest.fn(),
  isHealthy: jest.fn(),
};

// Mock the modules
jest.mock('../cache', () => ({
  getCacheService: jest.fn(),
  createCacheService: jest.fn(),
  ICache: {},
  CacheStats: {},
  RedisCacheService: jest.fn(),
  resetCacheService: jest.fn(),
}));

jest.mock('../geocoding', () => ({
  geocodingService: {
    validateAddress: jest.fn(),
    getStats: jest.fn(() => ({ requestCount: 0 })),
    getCircuitBreakerStats: jest.fn(),
    isHealthy: jest.fn(),
  },
  GeocodingService: jest.fn(),
  CensusClient: jest.fn(),
}));

// Import the mocked modules to set up the implementations
import * as cacheModule from '../cache';
import * as geocodingModule from '../geocoding';

(cacheModule.getCacheService as jest.Mock).mockReturnValue(mockCache);
(cacheModule.createCacheService as jest.Mock).mockReturnValue(mockCache);
Object.assign(geocodingModule.geocodingService, mockGeocodingService);

describe('AddressValidationService', () => {
  let service: AddressValidationService;
  const mockedGeocodingService = geocodingModule.geocodingService as jest.Mocked<typeof geocodingModule.geocodingService>;

  beforeEach(() => {
    jest.clearAllMocks();
    // Reset mock implementations
    mockCache.get.mockResolvedValue(undefined);
    mockCache.set.mockResolvedValue(undefined);
    mockCache.clear.mockResolvedValue(undefined);
    mockGeocodingService.validateAddress.mockReset();
    mockGeocodingService.getStats.mockReturnValue({ requestCount: 0 });
    service = new AddressValidationService();
  });

  describe('validate', () => {
    describe('with cache', () => {
      it('should return cached result if available', async () => {
        const cachedResponse = {
          success: true,
          originalAddress: '123 Main St, City, CA 94102',
          structuredAddress: {
            streetNumber: '123',
            streetName: 'Main St',
            unit: null,
            city: 'City',
            state: 'CA',
            zipCode: '94102',
          },
          formattedAddress: '123 Main St, City, CA 94102',
          status: ValidationStatus.VALID,
          confidence: 95,
          corrections: [],
          messages: [],
        };

        mockCache.get.mockResolvedValueOnce(cachedResponse);

        const result = await service.validate('123 Main St, City, CA 94102');

        expect(result._meta?.cached).toBe(true);
        expect(result._meta?.externalApiUsed).toBe(false);
        expect(mockedGeocodingService.validateAddress).not.toHaveBeenCalled();
      });

      it('should skip cache when skipCache=true', async () => {
        const geocodingResult: GeocodingResult = {
          found: true,
          matchedAddress: '123 MAIN ST, CITY, CA, 94102',
          confidence: 95,
          coordinates: { latitude: 37.7749, longitude: -122.4194 },
          components: {
            streetNumber: '123',
            streetName: 'MAIN ST',
            city: 'CITY',
            state: 'CA',
            zipCode: '94102',
          },
          source: 'census',
        };

        mockedGeocodingService.validateAddress.mockResolvedValueOnce(geocodingResult);

        const result = await service.validate('123 Main St, City, CA 94102', true);

        expect(mockCache.get).not.toHaveBeenCalled();
        expect(result._meta?.cached).toBe(false);
        expect(result._meta?.externalApiUsed).toBe(true);
      });

      it('should cache result after validation', async () => {
        const geocodingResult: GeocodingResult = {
          found: true,
          matchedAddress: '123 MAIN ST, CITY, CA, 94102',
          confidence: 95,
          coordinates: { latitude: 37.7749, longitude: -122.4194 },
          components: {
            streetNumber: '123',
            streetName: 'MAIN ST',
            city: 'CITY',
            state: 'CA',
            zipCode: '94102',
          },
          source: 'census',
        };

        mockCache.get.mockResolvedValueOnce(undefined);
        mockedGeocodingService.validateAddress.mockResolvedValueOnce(geocodingResult);

        await service.validate('123 Main St, City, CA 94102');

        expect(mockCache.set).toHaveBeenCalled();
      });
    });

    describe('with external API', () => {
      beforeEach(() => {
        mockCache.get.mockResolvedValue(undefined);
      });

      it('should use external API components when address is found', async () => {
        const geocodingResult: GeocodingResult = {
          found: true,
          matchedAddress: '1600 PENNSYLVANIA AVE NW, WASHINGTON, DC, 20500',
          confidence: 98,
          coordinates: { latitude: 38.897676, longitude: -77.036529 },
          components: {
            streetNumber: '1600',
            streetName: 'PENNSYLVANIA AVE NW',
            city: 'WASHINGTON',
            state: 'DC',
            zipCode: '20500',
          },
          source: 'census',
        };

        mockedGeocodingService.validateAddress.mockResolvedValueOnce(geocodingResult);

        const result = await service.validate('1600 Pennsylvania Ave NW, Washington, DC 20500');

        expect(result.success).toBe(true);
        expect(result.structuredAddress.streetNumber).toBe('1600');
        expect(result.structuredAddress.streetName).toBe('PENNSYLVANIA AVE NW');
        expect(result.structuredAddress.city).toBe('WASHINGTON');
        expect(result.structuredAddress.state).toBe('DC');
        expect(result.structuredAddress.zipCode).toBe('20500');
        expect(result._meta?.coordinates).toEqual({
          latitude: 38.897676,
          longitude: -77.036529,
        });
      });

      it('should fall back to local parsing when external API finds no match', async () => {
        const geocodingResult: GeocodingResult = {
          found: false,
          matchedAddress: null,
          confidence: 0,
          coordinates: null,
          components: null,
          source: 'census',
        };

        mockedGeocodingService.validateAddress.mockResolvedValueOnce(geocodingResult);

        const result = await service.validate('123 Main St, San Francisco, CA 94102');

        expect(result.success).toBe(true);
        expect(result.structuredAddress.streetNumber).toBe('123');
        expect(result.structuredAddress.state).toBe('CA');
        expect(result.messages).toContain(
          'Address could not be verified in USPS database. Using local parsing as fallback.'
        );
      });

      it('should include error message when external API fails', async () => {
        const geocodingResult: GeocodingResult = {
          found: false,
          matchedAddress: null,
          confidence: 0,
          coordinates: null,
          components: null,
          source: 'fallback',
          error: 'External API is unreachable',
        };

        mockedGeocodingService.validateAddress.mockResolvedValueOnce(geocodingResult);

        const result = await service.validate('123 Main St, City, CA 94102');

        expect(result.messages.some(m => m.includes('External validation warning'))).toBe(true);
      });
    });

    describe('validation status', () => {
      beforeEach(() => {
        mockCache.get.mockResolvedValue(undefined);
      });

      it('should return VALID status for verified address with no corrections', async () => {
        // Input address - will be normalized before comparison
        const inputAddress = '123 Main St, City, CA 94102';

        const geocodingResult: GeocodingResult = {
          found: true,
          // matchedAddress must match the normalized input exactly (case-insensitive)
          matchedAddress: '123 Main St, City, CA 94102',
          confidence: 95,
          coordinates: { latitude: 37.7749, longitude: -122.4194 },
          components: {
            streetNumber: '123',
            streetName: 'Main St',
            city: 'City',
            state: 'CA',
            zipCode: '94102',
          },
          source: 'census',
        };

        mockedGeocodingService.validateAddress.mockResolvedValueOnce(geocodingResult);

        const result = await service.validate(inputAddress);

        // When matchedAddress equals input and confidence >= 90, status should be VALID
        expect(result.status).toBe(ValidationStatus.VALID);
        expect(result.confidence).toBeGreaterThanOrEqual(90);
      });

      it('should return CORRECTED status when typos are fixed', async () => {
        const geocodingResult: GeocodingResult = {
          found: true,
          matchedAddress: '123 MAIN STREET, CITY, CA, 94102',
          confidence: 90,
          coordinates: { latitude: 37.7749, longitude: -122.4194 },
          components: {
            streetNumber: '123',
            streetName: 'MAIN STREET',
            city: 'CITY',
            state: 'CA',
            zipCode: '94102',
          },
          source: 'census',
        };

        mockedGeocodingService.validateAddress.mockResolvedValueOnce(geocodingResult);

        // Address with typo "Steet" -> "Street"
        const result = await service.validate('123 Main Steet, City, CA 94102');

        expect(result.status).toBe(ValidationStatus.CORRECTED);
        expect(result.corrections.length).toBeGreaterThan(0);
      });

      it('should return UNVERIFIABLE status for incomplete address', async () => {
        const geocodingResult: GeocodingResult = {
          found: false,
          matchedAddress: null,
          confidence: 0,
          coordinates: null,
          components: null,
          source: 'census',
        };

        mockedGeocodingService.validateAddress.mockResolvedValueOnce(geocodingResult);

        const result = await service.validate('somewhere');

        expect(result.status).toBe(ValidationStatus.UNVERIFIABLE);
        expect(result.confidence).toBeLessThan(50);
      });
    });

    describe('edge cases', () => {
      beforeEach(() => {
        mockCache.get.mockResolvedValue(undefined);
      });

      it('should handle empty address', async () => {
        const result = await service.validate('');

        expect(result.status).toBe(ValidationStatus.UNVERIFIABLE);
        expect(result.messages).toContain('Address cannot be empty');
        expect(mockedGeocodingService.validateAddress).not.toHaveBeenCalled();
      });

      it('should handle whitespace-only address', async () => {
        const result = await service.validate('   ');

        expect(result.status).toBe(ValidationStatus.UNVERIFIABLE);
      });

      it('should extract unit from original address', async () => {
        const geocodingResult: GeocodingResult = {
          found: true,
          matchedAddress: '123 MAIN ST, CITY, CA, 94102',
          confidence: 95,
          coordinates: { latitude: 37.7749, longitude: -122.4194 },
          components: {
            streetNumber: '123',
            streetName: 'MAIN ST',
            city: 'CITY',
            state: 'CA',
            zipCode: '94102',
          },
          source: 'census',
        };

        mockedGeocodingService.validateAddress.mockResolvedValueOnce(geocodingResult);

        const result = await service.validate('123 Main St Apt 4B, City, CA 94102');

        expect(result.structuredAddress.unit).toBe('Apt 4B');
      });
    });
  });

  describe('with disabled options', () => {
    it('should skip cache when cacheEnabled=false', async () => {
      const serviceNoCache = new AddressValidationService({ cacheEnabled: false });

      const geocodingResult: GeocodingResult = {
        found: true,
        matchedAddress: '123 MAIN ST, CITY, CA, 94102',
        confidence: 95,
        coordinates: null,
        components: {
          streetNumber: '123',
          streetName: 'MAIN ST',
          city: 'CITY',
          state: 'CA',
          zipCode: '94102',
        },
        source: 'census',
      };

      mockedGeocodingService.validateAddress.mockResolvedValueOnce(geocodingResult);

      await serviceNoCache.validate('123 Main St, City, CA 94102');

      expect(mockCache.get).not.toHaveBeenCalled();
      expect(mockCache.set).not.toHaveBeenCalled();
    });

    it('should skip external API when externalApiEnabled=false', async () => {
      const serviceNoApi = new AddressValidationService({ externalApiEnabled: false });
      mockCache.get.mockResolvedValue(undefined);

      const result = await serviceNoApi.validate('123 Main St, City, CA 94102');

      expect(mockedGeocodingService.validateAddress).not.toHaveBeenCalled();
      expect(result._meta?.externalApiUsed).toBe(false);
    });
  });

  describe('getCacheStats', () => {
    it('should return cache statistics', () => {
      mockCache.getStats.mockReturnValueOnce({
        keys: 5,
        hits: 10,
        misses: 3,
        hitRate: '76.92',
      });

      const stats = service.getCacheStats();

      expect(stats.keys).toBe(5);
      expect(stats.hits).toBe(10);
      expect(stats.misses).toBe(3);
    });
  });

  describe('getExternalApiStats', () => {
    it('should return external API statistics', () => {
      mockGeocodingService.getStats.mockReturnValueOnce({ requestCount: 42 });

      const stats = service.getExternalApiStats();

      expect(stats.requestCount).toBe(42);
    });
  });

  describe('clearCache', () => {
    it('should clear the cache', async () => {
      await service.clearCache();

      expect(mockCache.clear).toHaveBeenCalled();
    });
  });
});
