import { distance } from 'fastest-levenshtein';
import {
  GeocodingResult,
  CensusAddressMatch,
  CensusAddressComponents,
} from './geocoding.types';
import { CensusClient, CensusClientOptions } from './census.client';
import { logger } from '../../shared/utils';

/**
 * GeocodingService handles address validation using external APIs.
 * Primary: US Census Bureau Geocoding API (free, no API key required)
 */
export class GeocodingService {
  private client: CensusClient;
  private requestCount = 0;

  constructor(options?: CensusClientOptions) {
    this.client = new CensusClient(options);
  }

  async validateAddress(address: string): Promise<GeocodingResult> {
    try {
      const data = await this.client.geocode(address);
      this.requestCount++;

      if (!data.result?.addressMatches || data.result.addressMatches.length === 0) {
        return this.createNotFoundResult();
      }

      const match = data.result.addressMatches[0];
      return this.createSuccessResult(address, match);
    } catch (error) {
      return this.handleError(error);
    }
  }

  private createSuccessResult(
    inputAddress: string,
    match: CensusAddressMatch
  ): GeocodingResult {
    const components = match.addressComponents;
    const confidence = this.calculateConfidence(inputAddress, match.matchedAddress);

    return {
      found: true,
      matchedAddress: match.matchedAddress,
      confidence,
      coordinates: {
        latitude: match.coordinates.y,
        longitude: match.coordinates.x,
      },
      components: {
        streetNumber: components.fromAddress || null,
        streetName: this.buildStreetName(components),
        city: components.city || null,
        state: components.state || null,
        zipCode: components.zip || null,
      },
      source: 'census',
    };
  }

  private createNotFoundResult(): GeocodingResult {
    return {
      found: false,
      matchedAddress: null,
      confidence: 0,
      coordinates: null,
      components: null,
      source: 'census',
    };
  }

  private buildStreetName(components: CensusAddressComponents): string | null {
    const parts: string[] = [];

    if (components.preDirection) parts.push(components.preDirection);
    if (components.preQualifier) parts.push(components.preQualifier);
    if (components.preType) parts.push(components.preType);
    if (components.streetName) parts.push(components.streetName);
    if (components.suffixType) parts.push(components.suffixType);
    if (components.suffixDirection) parts.push(components.suffixDirection);
    if (components.suffixQualifier) parts.push(components.suffixQualifier);

    return parts.length > 0 ? parts.join(' ') : null;
  }

  private calculateConfidence(input: string, matched: string): number {
    const normalizedInput = input.toLowerCase().replace(/[^a-z0-9]/g, '');
    const normalizedMatched = matched.toLowerCase().replace(/[^a-z0-9]/g, '');

    const editDistance = distance(normalizedInput, normalizedMatched);
    const maxLength = Math.max(normalizedInput.length, normalizedMatched.length);

    const similarity = maxLength > 0 ? (1 - editDistance / maxLength) * 100 : 100;

    return Math.max(70, Math.round(similarity));
  }

  private handleError(error: unknown): GeocodingResult {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';

    logger.error('Geocoding service error', { error: errorMessage });

    return {
      found: false,
      matchedAddress: null,
      confidence: 0,
      coordinates: null,
      components: null,
      source: 'fallback',
      error: errorMessage,
    };
  }

  getStats(): { requestCount: number } {
    return {
      requestCount: this.requestCount,
    };
  }

  getCircuitBreakerStats() {
    return this.client.getCircuitBreakerStats();
  }

  isHealthy(): boolean {
    return this.client.isHealthy();
  }
}

export const geocodingService = new GeocodingService();
