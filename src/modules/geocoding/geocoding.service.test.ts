import axios from 'axios';
import { GeocodingService } from './geocoding.service';
import { CensusGeocodingResponse } from './geocoding.types';

// Mock axios
jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('GeocodingService', () => {
  let service: GeocodingService;
  let mockAxiosInstance: jest.Mocked<ReturnType<typeof axios.create>>;

  beforeEach(() => {
    jest.clearAllMocks();

    // Create mock axios instance
    mockAxiosInstance = {
      get: jest.fn(),
      post: jest.fn(),
      put: jest.fn(),
      delete: jest.fn(),
      patch: jest.fn(),
      request: jest.fn(),
      getUri: jest.fn(),
      defaults: {} as never,
      interceptors: {
        request: { use: jest.fn(), eject: jest.fn(), clear: jest.fn() },
        response: { use: jest.fn(), eject: jest.fn(), clear: jest.fn() },
      },
    } as unknown as jest.Mocked<ReturnType<typeof axios.create>>;

    mockedAxios.create.mockReturnValue(mockAxiosInstance);
    service = new GeocodingService();
  });

  describe('validateAddress', () => {
    const mockSuccessResponse: CensusGeocodingResponse = {
      result: {
        input: {
          address: { address: '1600 Pennsylvania Ave NW, Washington, DC 20500' },
          benchmark: { benchmarkName: 'Public_AR_Current', id: '4' },
        },
        addressMatches: [
          {
            matchedAddress: '1600 PENNSYLVANIA AVE NW, WASHINGTON, DC, 20500',
            coordinates: { x: -77.036529, y: 38.897676 },
            tigerLine: { tigerLineId: '123456', side: 'L' },
            addressComponents: {
              zip: '20500',
              streetName: 'PENNSYLVANIA',
              preType: '',
              city: 'WASHINGTON',
              preDirection: '',
              suffixDirection: 'NW',
              fromAddress: '1600',
              state: 'DC',
              suffixType: 'AVE',
              toAddress: '1600',
              suffixQualifier: '',
              preQualifier: '',
            },
          },
        ],
      },
    };

    it('should return found=true for matched address', async () => {
      mockAxiosInstance.get.mockResolvedValueOnce({ data: mockSuccessResponse });

      const result = await service.validateAddress('1600 Pennsylvania Ave NW, Washington, DC 20500');

      expect(result.found).toBe(true);
      expect(result.source).toBe('census');
      expect(result.matchedAddress).toBe('1600 PENNSYLVANIA AVE NW, WASHINGTON, DC, 20500');
      expect(result.coordinates).toEqual({
        latitude: 38.897676,
        longitude: -77.036529,
      });
      expect(result.components).toEqual({
        streetNumber: '1600',
        streetName: 'PENNSYLVANIA AVE NW',
        city: 'WASHINGTON',
        state: 'DC',
        zipCode: '20500',
      });
    });

    it('should return found=false for no matches', async () => {
      const noMatchResponse: CensusGeocodingResponse = {
        result: {
          input: {
            address: { address: '99999 Fake Street' },
            benchmark: { benchmarkName: 'Public_AR_Current', id: '4' },
          },
          addressMatches: [],
        },
      };

      mockAxiosInstance.get.mockResolvedValueOnce({ data: noMatchResponse });

      const result = await service.validateAddress('99999 Fake Street, Nowhere, XX 00000');

      expect(result.found).toBe(false);
      expect(result.source).toBe('census');
      expect(result.matchedAddress).toBeNull();
      expect(result.coordinates).toBeNull();
      expect(result.components).toBeNull();
    });

    it('should handle API timeout gracefully', async () => {
      const timeoutError = new Error('Request timeout');

      mockAxiosInstance.get.mockRejectedValueOnce(timeoutError);

      const result = await service.validateAddress('123 Main St');

      expect(result.found).toBe(false);
      expect(result.source).toBe('fallback');
      expect(result.error).toBeDefined();
    });

    it('should handle network errors gracefully', async () => {
      const networkError = new Error('Network Error');

      mockAxiosInstance.get.mockRejectedValueOnce(networkError);

      const result = await service.validateAddress('123 Main St');

      expect(result.found).toBe(false);
      expect(result.source).toBe('fallback');
      expect(result.error).toBeDefined();
    });

    it('should handle API error responses', async () => {
      const apiError = new Error('Request failed');

      mockAxiosInstance.get.mockRejectedValueOnce(apiError);

      const result = await service.validateAddress('123 Main St');

      expect(result.found).toBe(false);
      expect(result.source).toBe('fallback');
      expect(result.error).toBeDefined();
    });

    it('should calculate confidence score', async () => {
      mockAxiosInstance.get.mockResolvedValueOnce({ data: mockSuccessResponse });

      const result = await service.validateAddress('1600 Pennsylvania Ave NW, Washington, DC 20500');

      expect(result.confidence).toBeGreaterThanOrEqual(70);
      expect(result.confidence).toBeLessThanOrEqual(100);
    });

    it('should build street name from components', async () => {
      const responseWithFullStreet: CensusGeocodingResponse = {
        result: {
          input: {
            address: { address: '123 N Main St' },
            benchmark: { benchmarkName: 'Public_AR_Current', id: '4' },
          },
          addressMatches: [
            {
              matchedAddress: '123 N MAIN ST, CITY, ST, 12345',
              coordinates: { x: -100, y: 40 },
              tigerLine: { tigerLineId: '123', side: 'L' },
              addressComponents: {
                zip: '12345',
                streetName: 'MAIN',
                preType: '',
                city: 'CITY',
                preDirection: 'N',
                suffixDirection: '',
                fromAddress: '123',
                state: 'ST',
                suffixType: 'ST',
                toAddress: '123',
                suffixQualifier: '',
                preQualifier: '',
              },
            },
          ],
        },
      };

      mockAxiosInstance.get.mockResolvedValueOnce({ data: responseWithFullStreet });

      const result = await service.validateAddress('123 N Main St');

      expect(result.components?.streetName).toBe('N MAIN ST');
    });
  });

  describe('getStats', () => {
    it('should return request count', async () => {
      mockAxiosInstance.get.mockResolvedValue({
        data: {
          result: {
            input: { address: { address: '' }, benchmark: { benchmarkName: '', id: '' } },
            addressMatches: [],
          },
        },
      });

      // Make some requests
      await service.validateAddress('address1');
      await service.validateAddress('address2');

      const stats = service.getStats();
      expect(stats.requestCount).toBe(2);
    });
  });
});
