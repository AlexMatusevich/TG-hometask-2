import axios, { AxiosInstance, AxiosError } from 'axios';
import CircuitBreaker from 'opossum';
import { CensusGeocodingResponse } from './geocoding.types';
import { logger } from '../../shared/utils';
import { env } from '../../shared/config';

/**
 * Options for Census API client
 */
export interface CensusClientOptions {
  baseUrl?: string;
  timeout?: number;
  minRequestInterval?: number;
  circuitBreaker?: {
    timeout?: number;
    errorThresholdPercentage?: number;
    resetTimeout?: number;
    volumeThreshold?: number;
  };
}

/**
 * Census API Client with built-in circuit breaker and rate limiting.
 * Handles HTTP communication with the US Census Bureau Geocoding API.
 */
export class CensusClient {
  private client: AxiosInstance;
  private readonly baseUrl: string;
  private lastRequestTime = 0;
  private readonly minRequestInterval: number;
  private circuitBreaker: CircuitBreaker<[string], CensusGeocodingResponse>;

  constructor(options: CensusClientOptions = {}) {
    this.baseUrl = options.baseUrl ?? env.CENSUS_API_URL;
    this.minRequestInterval = options.minRequestInterval ?? 100;

    this.client = axios.create({
      timeout: options.timeout ?? 10000,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'AddressValidationAPI/1.0',
      },
    });

    const cbOptions = {
      timeout: options.circuitBreaker?.timeout ?? 15000,
      errorThresholdPercentage: options.circuitBreaker?.errorThresholdPercentage ?? 50,
      resetTimeout: options.circuitBreaker?.resetTimeout ?? 30000,
      volumeThreshold: options.circuitBreaker?.volumeThreshold ?? 5,
    };

    this.circuitBreaker = new CircuitBreaker(
      (address: string) => this.fetchAddress(address),
      cbOptions
    );

    this.circuitBreaker.on('open', () => {
      logger.warn('Census API circuit breaker opened - too many failures');
    });

    this.circuitBreaker.on('halfOpen', () => {
      logger.info('Census API circuit breaker half-open - testing recovery');
    });

    this.circuitBreaker.on('close', () => {
      logger.info('Census API circuit breaker closed - service recovered');
    });

    this.circuitBreaker.on('fallback', () => {
      logger.debug('Census API circuit breaker fallback triggered');
    });
  }

  async geocode(address: string): Promise<CensusGeocodingResponse> {
    try {
      return await this.circuitBreaker.fire(address);
    } catch (error) {
      throw this.normalizeError(error);
    }
  }

  private async fetchAddress(address: string): Promise<CensusGeocodingResponse> {
    await this.throttle();

    const response = await this.client.get<CensusGeocodingResponse>(this.baseUrl, {
      params: {
        address: address,
        benchmark: 'Public_AR_Current',
        format: 'json',
      },
    });

    return response.data;
  }

  private async throttle(): Promise<void> {
    const now = Date.now();
    const timeSinceLastRequest = now - this.lastRequestTime;

    if (timeSinceLastRequest < this.minRequestInterval) {
      await new Promise((resolve) =>
        setTimeout(resolve, this.minRequestInterval - timeSinceLastRequest)
      );
    }

    this.lastRequestTime = Date.now();
  }

  private normalizeError(error: unknown): Error {
    if (error instanceof AxiosError) {
      if (error.code === 'ECONNABORTED') {
        return new Error('External API request timed out');
      } else if (error.response) {
        return new Error(`External API error: ${error.response.status}`);
      } else if (error.request) {
        return new Error('External API is unreachable');
      }
      return new Error(error.message);
    }

    if (error instanceof Error) {
      if (error.message.includes('Timed out')) {
        return new Error('External API request timed out');
      }
      if (error.message.includes('Breaker is open')) {
        return new Error('External API temporarily unavailable (circuit breaker open)');
      }
      return error;
    }

    return new Error('Unknown error occurred');
  }

  getCircuitBreakerStats(): {
    state: string;
    stats: {
      fires: number;
      failures: number;
      successes: number;
      timeouts: number;
      fallbacks: number;
    };
  } {
    const stats = this.circuitBreaker.stats;
    return {
      state: this.circuitBreaker.opened ? 'open' : this.circuitBreaker.halfOpen ? 'half-open' : 'closed',
      stats: {
        fires: stats.fires,
        failures: stats.failures,
        successes: stats.successes,
        timeouts: stats.timeouts,
        fallbacks: stats.fallbacks,
      },
    };
  }

  isHealthy(): boolean {
    return !this.circuitBreaker.opened;
  }
}
